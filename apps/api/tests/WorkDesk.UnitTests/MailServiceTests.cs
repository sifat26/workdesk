using System.Net;
using System.Net.Sockets;
using FluentAssertions;
using ISendRequest = MailKit.ISendRequest;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Configuration;
using NSubstitute;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;
using WorkDesk.Services.Mail;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class MailServiceTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 18, 9, 0, 0, TimeSpan.Zero);
    private static readonly Guid UserId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    private static readonly Guid OtherUserId = Guid.Parse("22222222-2222-2222-2222-222222222222");
    private const string UserEmail = "user@example.com";
    private const string OtherUserEmail = "other@example.com";

    private static (MailService Service, WorkDeskDbContext Database, ISmtpTransport Transport, IDnsResolver Dns, FixedTimeProvider Time)
        CreateService(MailSettings? settings = null)
    {
        var database = TestSupport.CreateDatabase();
        database.Users.Add(new User
        {
            Id = UserId,
            Email = UserEmail,
            PasswordHash = "not-used",
            CreatedAt = Start,
        });
        database.SaveChanges();

        var transport = Substitute.For<ISmtpTransport>();
        transport.SendAsync(Arg.Any<SmtpConnectionOptions>(), Arg.Any<SmtpMessage>(), Arg.Any<CancellationToken>())
            .Returns(Task.CompletedTask);

        var dns = Substitute.For<IDnsResolver>();
        dns.ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(new[] { IPAddress.Parse("93.184.216.34") }));

        var time = new FixedTimeProvider(Start);
        var service = new MailService(database, settings ?? CreateSettings(), transport, dns, time);
        return (service, database, transport, dns, time);
    }

    private static MailSettings CreateSettings(
        string host = "smtp.example.com",
        string username = "",
        string password = "",
        string fromAddress = "noreply@example.com",
        string fromName = "WorkDesk",
        IReadOnlyList<string>? allowedSenders = null,
        int port = 587,
        bool useSsl = false,
        bool useStartTls = true,
        int maxRequestsPerMinute = 10,
        int maxHtmlBytes = 524288,
        bool allowCustomSmtp = true) =>
        new()
        {
            Host = host,
            Username = username,
            Password = password,
            FromAddress = fromAddress,
            FromName = fromName,
            AllowedSenders = allowedSenders ?? new[] { UserEmail },
            Port = port,
            UseSsl = useSsl,
            UseStartTls = useStartTls,
            MaxRequestsPerMinute = maxRequestsPerMinute,
            MaxHtmlBytes = maxHtmlBytes,
            AllowCustomSmtp = allowCustomSmtp,
        };

    private static MailSendCommand CreateCommand(
        IReadOnlyList<string>? to = null,
        IReadOnlyList<string>? cc = null,
        IReadOnlyList<string>? bcc = null,
        string? subject = "Hello",
        string? html = "<p>Hello</p>",
        string? text = null,
        string? replyTo = null,
        CustomSmtpCommand? customSmtp = null) =>
        new(
            to ?? new[] { "recipient@example.com" },
            cc,
            bcc,
            subject,
            html,
            text,
            replyTo,
            customSmtp);

    private static CustomSmtpCommand CreateCustom(
        string? host = "smtp.example.com",
        int? port = 587,
        bool useSsl = false,
        bool useStartTls = true,
        string? username = "custom-user",
        string? password = "custom-secret",
        string? fromAddress = "custom@example.com",
        string? fromName = "Custom Sender") =>
        new(host, port, useSsl, useStartTls, username, password, fromAddress, fromName);

    [Fact]
    public void MailSettings_loads_defaults_and_clamps_invalid_values()
    {
        var defaults = MailSettings.Load(new ConfigurationBuilder().Build());

        defaults.Host.Should().BeEmpty();
        defaults.Username.Should().BeEmpty();
        defaults.Password.Should().BeEmpty();
        defaults.FromAddress.Should().BeEmpty();
        defaults.FromName.Should().Be("WorkDesk");
        defaults.AllowedSenders.Should().BeEmpty();
        defaults.Port.Should().Be(587);
        defaults.UseSsl.Should().BeFalse();
        defaults.UseStartTls.Should().BeTrue();
        defaults.MaxRequestsPerMinute.Should().Be(10);
        defaults.MaxHtmlBytes.Should().Be(524288);
        defaults.AllowCustomSmtp.Should().BeTrue();

        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Mail:Host"] = " smtp.example.com ",
            ["Mail:Port"] = "not-a-port",
            ["Mail:UseSsl"] = "not-a-bool",
            ["Mail:UseStartTls"] = "false",
            ["Mail:MaxHtmlBytes"] = "0",
            ["Mail:MaxRequestsPerMinute"] = "-5",
            ["Mail:AllowCustomSmtp"] = "false",
            ["Mail:AllowedSenders:0"] = " User@Example.com ",
            ["Mail:AllowedSenders:1"] = "second@example.com",
            ["Mail:FromAddress"] = " noreply@example.com ",
            ["Mail:FromName"] = "",
        }).Build();

        var loaded = MailSettings.Load(configuration);

        loaded.Host.Should().Be("smtp.example.com");
        loaded.Port.Should().Be(587);
        loaded.UseSsl.Should().BeFalse();
        loaded.UseStartTls.Should().BeFalse();
        loaded.MaxHtmlBytes.Should().Be(524288);
        loaded.MaxRequestsPerMinute.Should().Be(10);
        loaded.AllowCustomSmtp.Should().BeFalse();
        loaded.AllowedSenders.Should().Equal("User@Example.com", "second@example.com");
        loaded.FromAddress.Should().Be("noreply@example.com");
        loaded.FromName.Should().Be("WorkDesk");

        var capped = MailSettings.Load(new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Mail:Port"] = "70000",
            ["Mail:MaxHtmlBytes"] = "999999999",
            ["Mail:MaxRequestsPerMinute"] = "999999",
        }).Build());

        capped.Port.Should().Be(587);
        capped.MaxHtmlBytes.Should().Be(MailSettings.MaxHtmlBytesLimit);
        capped.MaxRequestsPerMinute.Should().Be(MailSettings.MaxRequestsPerMinuteLimit);
    }

    [Fact]
    public async Task Status_reports_configuration_and_case_insensitive_allowed_sender()
    {
        var (service, _, _, _, _) = CreateService(CreateSettings(allowedSenders: new[] { "USER@EXAMPLE.COM" }));

        var status = await service.GetStatusAsync(UserId, CancellationToken.None);

        status.ServerSmtpConfigured.Should().BeTrue();
        status.UserAllowedForServerSmtp.Should().BeTrue();
        status.AllowCustomSmtp.Should().BeTrue();
        status.MaxHtmlBytes.Should().Be(524288);
        status.MaxRequestsPerMinute.Should().Be(10);
    }

    [Fact]
    public async Task Status_allows_username_match_and_reports_unconfigured_server()
    {
        var (service, _, _, _, _) = CreateService(CreateSettings(
            username: "USER@EXAMPLE.COM",
            allowedSenders: Array.Empty<string>()));
        var allowed = await service.GetStatusAsync(UserId, CancellationToken.None);
        allowed.ServerSmtpConfigured.Should().BeTrue();
        allowed.UserAllowedForServerSmtp.Should().BeTrue();

        var (unconfigured, _, _, _, _) = CreateService(CreateSettings(
            host: "",
            allowedSenders: Array.Empty<string>()));
        var status = await unconfigured.GetStatusAsync(UserId, CancellationToken.None);
        status.ServerSmtpConfigured.Should().BeFalse();
        status.UserAllowedForServerSmtp.Should().BeFalse();

        var (invalidFrom, _, _, _, _) = CreateService(CreateSettings(fromAddress: "not-an-email"));
        var invalid = await invalidFrom.GetStatusAsync(UserId, CancellationToken.None);
        invalid.ServerSmtpConfigured.Should().BeFalse();
    }

    [Fact]
    public async Task Server_send_throws_forbidden_when_unconfigured_or_not_allowed()
    {
        var (unconfigured, _, unconfiguredTransport, _, _) = CreateService(CreateSettings(host: ""));
        var unconfiguredAct = () => unconfigured.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await unconfiguredAct.Should().ThrowAsync<ForbiddenException>();
        await unconfiguredTransport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());

        var (notAllowed, _, notAllowedTransport, _, _) = CreateService(CreateSettings(allowedSenders: Array.Empty<string>()));
        var notAllowedAct = () => notAllowed.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await notAllowedAct.Should().ThrowAsync<ForbiddenException>();
        await notAllowedTransport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Server_send_uses_configured_options_and_mocked_transport()
    {
        var settings = CreateSettings(
            host: "smtp.example.com",
            username: "mailer",
            password: "server-secret",
            fromAddress: "noreply@example.com",
            fromName: "WorkDesk Mail",
            allowedSenders: new[] { "USER@EXAMPLE.COM" });
        var (service, _, transport, _, _) = CreateService(settings);
        var command = CreateCommand(
            to: new[] { "to@example.com" },
            cc: new[] { "cc@example.com" },
            bcc: new[] { "bcc@example.com" },
            subject: "Subject",
            html: "<b>Hi</b>",
            text: "Hi",
            replyTo: "reply@example.com");

        var result = await service.SendAsync(UserId, command, CancellationToken.None);

        result.Sent.Should().BeTrue();
        await transport.Received(1).SendAsync(
            Arg.Is<SmtpConnectionOptions>(options =>
                options.Host == "smtp.example.com"
                && options.Port == 587
                && !options.UseSsl
                && options.UseStartTls
                && options.Username == "mailer"
                && options.Password == "server-secret"
                && options.FromAddress == "noreply@example.com"
                && options.FromName == "WorkDesk Mail"),
            Arg.Is<SmtpMessage>(message =>
                message.To.SequenceEqual(new[] { "to@example.com" })
                && message.Cc.SequenceEqual(new[] { "cc@example.com" })
                && message.Bcc.SequenceEqual(new[] { "bcc@example.com" })
                && message.Subject == "Subject"
                && message.Html == "<b>Hi</b>"
                && message.Text == "Hi"
                && message.ReplyTo == "reply@example.com"),
            CancellationToken.None);
    }

    [Fact]
    public async Task Custom_send_uses_custom_options_and_public_dns_resolution()
    {
        var settings = CreateSettings(host: "", fromAddress: "", allowedSenders: Array.Empty<string>());
        var (service, _, transport, dns, _) = CreateService(settings);
        var custom = CreateCustom(
            host: "smtp.example.com",
            port: 465,
            useSsl: true,
            useStartTls: false);
        var command = CreateCommand(
            to: new[] { "to@example.com" },
            cc: new[] { "cc@example.com" },
            bcc: new[] { "bcc@example.com" },
            subject: "Custom Subject",
            html: "<p>Custom</p>",
            text: "Custom",
            replyTo: "reply@example.com",
            customSmtp: custom);

        var result = await service.SendAsync(UserId, command, CancellationToken.None);

        result.Sent.Should().BeTrue();
        await dns.Received(1).ResolveAsync("smtp.example.com", Arg.Any<CancellationToken>());
        await transport.Received(1).SendAsync(
            Arg.Is<SmtpConnectionOptions>(options =>
                options.Host == "smtp.example.com"
                && options.Port == 465
                && options.UseSsl
                && !options.UseStartTls
                && options.Username == "custom-user"
                && options.Password == "custom-secret"
                && options.FromAddress == "custom@example.com"
                && options.FromName == "Custom Sender"),
            Arg.Is<SmtpMessage>(message =>
                message.To.SequenceEqual(new[] { "to@example.com" })
                && message.Cc.SequenceEqual(new[] { "cc@example.com" })
                && message.Bcc.SequenceEqual(new[] { "bcc@example.com" })
                && message.Subject == "Custom Subject"
                && message.Html == "<p>Custom</p>"
                && message.Text == "Custom"
                && message.ReplyTo == "reply@example.com"),
            CancellationToken.None);
    }

    [Fact]
    public async Task Custom_send_is_forbidden_when_disabled()
    {
        var (service, _, transport, dns, _) = CreateService(CreateSettings(allowCustomSmtp: false));
        var act = () => service.SendAsync(
            UserId,
            CreateCommand(customSmtp: CreateCustom()),
            CancellationToken.None);

        await act.Should().ThrowAsync<ForbiddenException>();
        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
        await dns.DidNotReceive().ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Send_rejects_empty_excess_and_invalid_recipients()
    {
        var (service, _, transport, _, _) = CreateService();
        var invalidCommands = new[]
        {
            CreateCommand(to: Array.Empty<string>()),
            CreateCommand(to: Enumerable.Range(0, 21).Select(index => $"user{index}@example.com").ToArray()),
            CreateCommand(to: new[] { "not-an-email" }),
            CreateCommand(to: new[] { "user@example.com" }, cc: new[] { "a@example.com\r\nBcc: evil@example.com" }),
            CreateCommand(to: new[] { "user@example.com" }, bcc: new[] { "a@example.com " }),
            CreateCommand(to: new[] { "user@example.com" }, replyTo: "not-an-email"),
        };

        foreach (var command in invalidCommands)
        {
            var act = () => service.SendAsync(UserId, command, CancellationToken.None);
            await act.Should().ThrowAsync<DomainValidationException>();
        }

        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Send_allows_twenty_total_recipients()
    {
        var (service, _, transport, _, _) = CreateService();
        var to = Enumerable.Range(0, 10).Select(index => $"to{index}@example.com").ToArray();
        var cc = Enumerable.Range(0, 5).Select(index => $"cc{index}@example.com").ToArray();
        var bcc = Enumerable.Range(0, 5).Select(index => $"bcc{index}@example.com").ToArray();

        var result = await service.SendAsync(UserId, CreateCommand(to: to, cc: cc, bcc: bcc), CancellationToken.None);

        result.Sent.Should().BeTrue();
        await transport.Received(1).SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Is<SmtpMessage>(message => message.To.Count + message.Cc.Count + message.Bcc.Count == 20),
            CancellationToken.None);
    }

    [Fact]
    public async Task Send_rejects_crlf_and_control_characters()
    {
        var (service, _, transport, _, _) = CreateService();
        var invalidCommands = new[]
        {
            CreateCommand(subject: "Hello\r\nBcc: evil@example.com"),
            CreateCommand(subject: "Hello\tWorld"),
            CreateCommand(replyTo: "reply@example.com\r\nBcc: evil@example.com"),
            CreateCommand(customSmtp: CreateCustom(fromName: "Sender\r\nBcc: evil@example.com")),
            CreateCommand(customSmtp: CreateCustom(username: "smtp-user\r\nAUTH PLAIN")),
            CreateCommand(customSmtp: CreateCustom(fromAddress: "custom@example.com\r\n")),
        };

        foreach (var command in invalidCommands)
        {
            var act = () => service.SendAsync(UserId, command, CancellationToken.None);
            await act.Should().ThrowAsync<DomainValidationException>();
        }

        var (badServerName, _, badServerTransport, _, _) = CreateService(CreateSettings(fromName: "Bad\r\nName"));
        var serverAct = () => badServerName.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await serverAct.Should().ThrowAsync<DomainValidationException>();

        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
        await badServerTransport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Custom_send_validates_from_address_name_and_username()
    {
        var (service, _, transport, _, _) = CreateService();
        var invalidCommands = new[]
        {
            CreateCommand(customSmtp: CreateCustom(fromAddress: "not-an-email")),
            CreateCommand(customSmtp: CreateCustom(fromName: "")),
            CreateCommand(customSmtp: CreateCustom(fromName: "Bad\r\nName")),
            CreateCommand(customSmtp: CreateCustom(username: "bad\r\nuser")),
        };

        foreach (var command in invalidCommands)
        {
            var act = () => service.SendAsync(UserId, command, CancellationToken.None);
            await act.Should().ThrowAsync<DomainValidationException>();
        }

        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Send_enforces_utf8_html_byte_limit()
    {
        var (service, _, transport, _, _) = CreateService(CreateSettings(maxHtmlBytes: 10));
        var tooLarge = CreateCommand(html: "éééééé");

        var rejected = () => service.SendAsync(UserId, tooLarge, CancellationToken.None);
        await rejected.Should().ThrowAsync<DomainValidationException>();
        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());

        var result = await service.SendAsync(
            UserId,
            CreateCommand(html: "1234567890"),
            CancellationToken.None);

        result.Sent.Should().BeTrue();
        await transport.Received(1).SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Is<SmtpMessage>(message => message.Html == "1234567890"),
            CancellationToken.None);
    }

    [Theory]
    [InlineData(80)]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(65535)]
    public async Task Custom_send_rejects_disallowed_ports(int port)
    {
        var (service, _, transport, dns, _) = CreateService();
        var act = () => service.SendAsync(
            UserId,
            CreateCommand(customSmtp: CreateCustom(port: port)),
            CancellationToken.None);

        await act.Should().ThrowAsync<DomainValidationException>();
        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
        await dns.DidNotReceive().ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData("localhost")]
    [InlineData("LOCALHOST.")]
    [InlineData("smtp.local")]
    [InlineData("smtp.internal")]
    [InlineData("127.0.0.1")]
    [InlineData("10.0.0.1")]
    [InlineData("172.16.0.1")]
    [InlineData("192.168.1.1")]
    [InlineData("169.254.1.1")]
    [InlineData("0.0.0.0")]
    [InlineData("224.0.0.1")]
    [InlineData("255.255.255.255")]
    [InlineData("::1")]
    [InlineData("fc00::1")]
    [InlineData("fe80::1")]
    [InlineData("::ffff:127.0.0.1")]
    [InlineData("[::1]")]
    [InlineData("smtp.example.com.")]
    public async Task Custom_send_blocks_unsafe_hosts_without_transport_call(string host)
    {
        var (service, _, transport, dns, _) = CreateService();
        var act = () => service.SendAsync(
            UserId,
            CreateCommand(customSmtp: CreateCustom(host: host)),
            CancellationToken.None);

        await act.Should().ThrowAsync<DomainValidationException>();
        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
        await dns.DidNotReceive().ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData("10.0.0.5")]
    [InlineData("192.168.10.4")]
    [InlineData("::1")]
    [InlineData("fe80::1")]
    [InlineData("::ffff:172.16.0.5")]
    public async Task Custom_send_blocks_any_private_dns_resolved_address(string privateAddress)
    {
        var (service, _, transport, dns, _) = CreateService();
        dns.ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(new[]
            {
                IPAddress.Parse("93.184.216.34"),
                IPAddress.Parse(privateAddress),
            }));

        var act = () => service.SendAsync(
            UserId,
            CreateCommand(customSmtp: CreateCustom(host: "smtp.example.com")),
            CancellationToken.None);

        await act.Should().ThrowAsync<DomainValidationException>();
        await dns.Received(1).ResolveAsync("smtp.example.com", Arg.Any<CancellationToken>());
        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Custom_send_rejects_dns_resolution_failure()
    {
        var (service, _, transport, dns, _) = CreateService();
        dns.ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromException<IPAddress[]>(new InvalidOperationException("dns failed")));

        var act = () => service.SendAsync(
            UserId,
            CreateCommand(customSmtp: CreateCustom(host: "smtp.example.com")),
            CancellationToken.None);

        await act.Should().ThrowAsync<DomainValidationException>();
        await transport.DidNotReceive().SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Rate_limit_enforces_per_user_sliding_window()
    {
        var settings = CreateSettings(
            allowedSenders: new[] { UserEmail, OtherUserEmail },
            maxRequestsPerMinute: 2);
        var (service, database, transport, _, time) = CreateService(settings);
        database.Users.Add(new User
        {
            Id = OtherUserId,
            Email = OtherUserEmail,
            PasswordHash = "not-used",
            CreatedAt = Start,
        });
        await database.SaveChangesAsync();

        await service.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await service.SendAsync(UserId, CreateCommand(), CancellationToken.None);

        var limited = () => service.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await limited.Should().ThrowAsync<RateLimitException>();
        await transport.Received(2).SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());

        time.UtcNow = Start.AddSeconds(10);
        await service.SendAsync(OtherUserId, CreateCommand(), CancellationToken.None);
        await transport.Received(3).SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());

        time.UtcNow = Start.AddSeconds(59);
        var stillLimited = () => service.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await stillLimited.Should().ThrowAsync<RateLimitException>();

        time.UtcNow = Start.AddSeconds(60);
        await service.SendAsync(UserId, CreateCommand(), CancellationToken.None);
        await transport.Received(4).SendAsync(
            Arg.Any<SmtpConnectionOptions>(),
            Arg.Any<SmtpMessage>(),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Custom_send_pins_the_validated_dns_address_for_transport()
    {
        var (service, _, transport, dns, _) = CreateService();
        var approved = IPAddress.Parse("93.184.216.34");
        dns.ResolveAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(new[] { approved }));
        await service.SendAsync(UserId, CreateCommand(customSmtp: CreateCustom()), CancellationToken.None);
        await dns.Received(1).ResolveAsync("smtp.example.com", Arg.Any<CancellationToken>());
        await transport.Received(1).SendAsync(
            Arg.Is<SmtpConnectionOptions>(options => options.Host == "smtp.example.com"
                && options.ApprovedAddress != null && options.ApprovedAddress.Equals(approved)),
            Arg.Any<SmtpMessage>(), Arg.Any<CancellationToken>());
    }

    [Theory]
    [InlineData(false, true, SecureSocketOptions.StartTls)]
    [InlineData(true, false, SecureSocketOptions.SslOnConnect)]
    public async Task Transport_connects_only_approved_ip_and_preserves_tls_hostname(
        bool useSsl, bool useStartTls, SecureSocketOptions expectedSecurity)
    {
        var client = Substitute.For<ISmtpClient>();
        client.IsConnected.Returns(true);
        var approved = IPAddress.Parse("93.184.216.34");
        IPEndPoint? connectedEndpoint = null;
        Socket? ownedSocket = null;
        var transport = new MailKitSmtpTransport(() => client, (socket, endpoint, token) =>
        {
            token.CanBeCanceled.Should().BeTrue();
            ownedSocket = socket;
            connectedEndpoint = endpoint;
            return ValueTask.CompletedTask;
        });
        var options = new SmtpConnectionOptions("smtp.example.com", 587, useSsl, useStartTls,
            "synthetic-user", "synthetic-password", "sender@example.com", "Synthetic Sender")
        { ApprovedAddress = approved };
        await transport.SendAsync(options, new SmtpMessage(["recipient@example.com"], [], [],
            "Synthetic subject", "<p>Synthetic body</p>", null, null), CancellationToken.None);

        connectedEndpoint.Should().Be(new IPEndPoint(approved, 587));
        await client.Received(1).ConnectAsync(Arg.Is<Socket>(socket => ReferenceEquals(socket, ownedSocket)),
            "smtp.example.com", 587, expectedSecurity, Arg.Any<CancellationToken>());
        await client.DidNotReceive().ConnectAsync(Arg.Any<string>(), Arg.Any<int>(),
            Arg.Any<SecureSocketOptions>(), Arg.Any<CancellationToken>());
        await client.Received(1).AuthenticateAsync("synthetic-user", "synthetic-password", Arg.Any<CancellationToken>());
        await client.Received(1).SendAsync(Arg.Any<ISendRequest>(), Arg.Any<CancellationToken>());
        await client.Received(1).DisconnectAsync(true, Arg.Any<CancellationToken>());
        ownedSocket!.SafeHandle.IsClosed.Should().BeTrue();
        client.Received(1).Dispose();
    }

    [Fact]
    public async Task Transport_disposes_owned_socket_when_connect_fails_without_sending()
    {
        var client = Substitute.For<ISmtpClient>();
        Socket? ownedSocket = null;
        var transport = new MailKitSmtpTransport(() => client, (socket, _, _) =>
        {
            ownedSocket = socket;
            throw new SocketException();
        });
        var options = new SmtpConnectionOptions("smtp.example.com", 587, false, true,
            "", "", "sender@example.com", "Synthetic Sender")
        { ApprovedAddress = IPAddress.Parse("93.184.216.34") };
        var act = () => transport.SendAsync(options, new SmtpMessage(["recipient@example.com"], [], [],
            "Synthetic subject", "<p>Synthetic body</p>", null, null), CancellationToken.None);
        await act.Should().ThrowAsync<SocketException>();
        ownedSocket!.SafeHandle.IsClosed.Should().BeTrue();
        await client.DidNotReceive().SendAsync(Arg.Any<ISendRequest>(), Arg.Any<CancellationToken>());
        client.Received(1).Dispose();
    }

    [Fact]
    public async Task Transport_failures_are_sanitized_without_credential_leakage()
    {
        var settings = CreateSettings(
            host: "",
            password: "server-secret",
            fromAddress: "",
            allowedSenders: Array.Empty<string>());
        settings.ToString().Should().NotContain("server-secret");

        var (service, _, transport, _, _) = CreateService(settings);
        transport.SendAsync(Arg.Any<SmtpConnectionOptions>(), Arg.Any<SmtpMessage>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromException(new InvalidOperationException(
                "auth failed custom-user super-secret-password")));
        var custom = CreateCustom(username: "sensitive-user", password: "super-secret-password");
        custom.ToString().Should().NotContain("super-secret-password").And.NotContain("sensitive-user");

        var act = () => service.SendAsync(
            UserId,
            CreateCommand(customSmtp: custom),
            CancellationToken.None);

        var exception = await act.Should().ThrowAsync<MailDeliveryException>();
        exception.Which.Message.Should().Be("Email delivery failed.");
        exception.Which.ToString().Should().NotContain("super-secret-password").And.NotContain("sensitive-user");
    }
}
