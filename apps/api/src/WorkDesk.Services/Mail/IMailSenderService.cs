namespace WorkDesk.Services.Mail;

public sealed record CustomSmtpCommand(
    string? Host,
    int? Port,
    bool UseSsl,
    bool UseStartTls,
    string? Username,
    string? Password,
    string? FromAddress,
    string? FromName)
{
    public override string ToString() =>
        $"CustomSmtpCommand {{ Host = {Host}, Port = {Port}, UseSsl = {UseSsl}, UseStartTls = {UseStartTls}, FromAddress = {FromAddress}, FromName = {FromName} }}";
}

public sealed record MailSendCommand(
    IReadOnlyList<string>? To,
    IReadOnlyList<string>? Cc,
    IReadOnlyList<string>? Bcc,
    string? Subject,
    string? Html,
    string? Text,
    string? ReplyTo,
    CustomSmtpCommand? CustomSmtp);

public sealed record MailStatusResult(
    bool ServerSmtpConfigured,
    bool UserAllowedForServerSmtp,
    bool AllowCustomSmtp,
    int MaxHtmlBytes,
    int MaxRequestsPerMinute);

public sealed record MailSendResult(bool Sent);

public interface IMailSenderService
{
    Task<MailStatusResult> GetStatusAsync(Guid userId, CancellationToken cancellationToken);

    Task<MailSendResult> SendAsync(Guid userId, MailSendCommand command, CancellationToken cancellationToken);
}
