using System.Net;
using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;

namespace WorkDesk.Services.Mail;

public sealed class MailService : IMailSenderService
{
    private const int MaxRecipients = 20;
    private readonly WorkDeskDbContext _database;
    private readonly MailSettings _settings;
    private readonly ISmtpTransport _transport;
    private readonly IDnsResolver _dnsResolver;
    private readonly TimeProvider _timeProvider;
    private readonly MailRateLimiter _rateLimiter;

    public MailService(
        WorkDeskDbContext database,
        MailSettings settings,
        ISmtpTransport transport,
        IDnsResolver dnsResolver,
        TimeProvider timeProvider,
        MailRateLimiter rateLimiter)
    {
        _database = database;
        _settings = settings;
        _transport = transport;
        _dnsResolver = dnsResolver;
        _timeProvider = timeProvider;
        _rateLimiter = rateLimiter;
    }

    public MailService(
        WorkDeskDbContext database,
        MailSettings settings,
        ISmtpTransport transport,
        IDnsResolver dnsResolver,
        TimeProvider timeProvider)
        : this(database, settings, transport, dnsResolver, timeProvider, new MailRateLimiter())
    {
    }

    public async Task<MailStatusResult> GetStatusAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await _database.Users.AsNoTracking().SingleOrDefaultAsync(
            candidate => candidate.Id == userId,
            cancellationToken);
        if (user is null) throw new UnauthorizedException();

        return new MailStatusResult(
            _settings.ServerSmtpConfigured,
            IsUserAllowedForServerSmtp(user.Email),
            _settings.AllowCustomSmtp,
            _settings.MaxHtmlBytes,
            _settings.MaxRequestsPerMinute);
    }

    public async Task<MailSendResult> SendAsync(
        Guid userId,
        MailSendCommand command,
        CancellationToken cancellationToken)
    {
        var to = ValidateRecipients(command.To, required: true);
        var cc = ValidateRecipients(command.Cc, required: false);
        var bcc = ValidateRecipients(command.Bcc, required: false);
        if (to.Count + cc.Count + bcc.Count > MaxRecipients)
            throw new DomainValidationException("Too many recipients.");

        var subject = MailValidation.ValidateSubject(command.Subject);
        var html = MailValidation.ValidateHtml(command.Html, _settings.MaxHtmlBytes);
        var replyTo = string.IsNullOrEmpty(command.ReplyTo)
            ? null
            : MailValidation.ValidateReplyTo(command.ReplyTo);

        var user = await _database.Users.AsNoTracking().SingleOrDefaultAsync(
            candidate => candidate.Id == userId,
            cancellationToken);
        if (user is null) throw new UnauthorizedException();

        var now = _timeProvider.GetUtcNow();
        if (!_rateLimiter.TryAcquire(userId, now, _settings.MaxRequestsPerMinute))
            throw new RateLimitException();

        SmtpConnectionOptions options;
        if (command.CustomSmtp is null)
        {
            if (!_settings.ServerSmtpConfigured || !IsUserAllowedForServerSmtp(user.Email))
                throw new ForbiddenException("Server SMTP is not available for this user.");

            options = new SmtpConnectionOptions(
                _settings.Host.Trim(),
                _settings.Port,
                _settings.UseSsl,
                _settings.UseStartTls,
                MailValidation.ValidateUsername(_settings.Username),
                _settings.Password ?? string.Empty,
                _settings.FromAddress.Trim(),
                MailValidation.ValidateFromName(_settings.FromName));
        }
        else
        {
            if (!_settings.AllowCustomSmtp)
                throw new ForbiddenException("Custom SMTP is disabled.");
            options = await BuildCustomOptionsAsync(command.CustomSmtp, cancellationToken);
        }

        var message = new SmtpMessage(
            to,
            cc,
            bcc,
            subject,
            html,
            command.Text,
            replyTo);

        try
        {
            await _transport.SendAsync(options, message, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception)
        {
            throw new MailDeliveryException();
        }

        return new MailSendResult(true);
    }

    private async Task<SmtpConnectionOptions> BuildCustomOptionsAsync(
        CustomSmtpCommand custom,
        CancellationToken cancellationToken)
    {
        if (custom.Port is not int port || port is not (25 or 465 or 587 or 2525))
            throw new DomainValidationException("Custom SMTP port is not allowed.");

        var fromAddress = MailValidation.RequireValidEmail(
            custom.FromAddress,
            "Sender email address is invalid.");
        var fromName = MailValidation.ValidateFromName(custom.FromName);
        var username = MailValidation.ValidateUsername(custom.Username);
        var password = custom.Password ?? string.Empty;
        var (host, address) = await ValidateCustomHostAsync(custom.Host, cancellationToken);

        return new SmtpConnectionOptions(
            host,
            port,
            custom.UseSsl,
            custom.UseStartTls,
            username,
            password,
            fromAddress,
            fromName) { ApprovedAddress = address };
    }

    private async Task<(string Host, IPAddress Address)> ValidateCustomHostAsync(string? value, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new DomainValidationException("Custom SMTP host is required.");
        if (value.Length > 253 || MailValidation.ContainsWhitespaceOrControl(value))
            throw new DomainValidationException("Custom SMTP host is invalid.");
        if (value.EndsWith(".", StringComparison.Ordinal) || value.Contains("%", StringComparison.Ordinal))
            throw new DomainValidationException("Custom SMTP host is invalid.");

        var host = value;
        var literalCandidate = host.StartsWith("[", StringComparison.Ordinal) && host.EndsWith("]", StringComparison.Ordinal)
            ? host[1..^1]
            : host;
        if (IPAddress.TryParse(literalCandidate, out var literalAddress))
        {
            if (MailValidation.IsBlockedAddress(literalAddress))
                throw new DomainValidationException("Custom SMTP host is not allowed.");
            return (literalAddress.ToString(), literalAddress);
        }

        var lower = host.ToLowerInvariant();
        if (lower == "localhost"
            || lower.EndsWith(".localhost", StringComparison.Ordinal)
            || lower == "local"
            || lower.EndsWith(".local", StringComparison.Ordinal)
            || lower == "internal"
            || lower.EndsWith(".internal", StringComparison.Ordinal))
            throw new DomainValidationException("Custom SMTP host is not allowed.");

        ValidateHostnameSyntax(host);

        IPAddress[] addresses;
        using var resolutionTimeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        resolutionTimeout.CancelAfter(TimeSpan.FromSeconds(5));
        try
        {
            addresses = await _dnsResolver.ResolveAsync(host, resolutionTimeout.Token);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception)
        {
            throw new DomainValidationException("Custom SMTP host could not be resolved.");
        }

        if (addresses is null || addresses.Length == 0)
            throw new DomainValidationException("Custom SMTP host could not be resolved.");
        if (addresses.Any(address => MailValidation.IsBlockedAddress(address)))
            throw new DomainValidationException("Custom SMTP host is not allowed.");

        return (host, addresses[0]);
    }

    private static void ValidateHostnameSyntax(string host)
    {
        if (!host.Contains(".", StringComparison.Ordinal))
            throw new DomainValidationException("Custom SMTP host is invalid.");
        if (Uri.CheckHostName(host) != UriHostNameType.Dns)
            throw new DomainValidationException("Custom SMTP host is invalid.");

        foreach (var label in host.Split('.'))
        {
            if (label.Length is 0 or > 63)
                throw new DomainValidationException("Custom SMTP host is invalid.");
            if (label[0] == '-' || label[^1] == '-')
                throw new DomainValidationException("Custom SMTP host is invalid.");
            foreach (var character in label)
            {
                if (!char.IsAsciiLetterOrDigit(character) && character != '-')
                    throw new DomainValidationException("Custom SMTP host is invalid.");
            }
        }
    }

    private bool IsUserAllowedForServerSmtp(string? userEmail)
    {
        if (string.IsNullOrWhiteSpace(userEmail)) return false;
        var email = userEmail.Trim();
        if (!string.IsNullOrWhiteSpace(_settings.Username)
            && string.Equals(email, _settings.Username.Trim(), StringComparison.OrdinalIgnoreCase))
            return true;

        foreach (var sender in _settings.AllowedSenders)
        {
            if (string.Equals(sender.Trim(), email, StringComparison.OrdinalIgnoreCase))
                return true;
        }

        return false;
    }

    private static List<string> ValidateRecipients(IReadOnlyList<string>? addresses, bool required)
    {
        if (addresses is null)
        {
            if (required) throw new DomainValidationException("At least one recipient is required.");
            return new List<string>();
        }
        if (required && addresses.Count == 0)
            throw new DomainValidationException("At least one recipient is required.");

        var validated = new List<string>(addresses.Count);
        foreach (var address in addresses)
        {
            if (!MailValidation.IsValidEmail(address))
                throw new DomainValidationException("One or more recipient email addresses are invalid.");
            validated.Add(address!);
        }

        return validated;
    }
}
