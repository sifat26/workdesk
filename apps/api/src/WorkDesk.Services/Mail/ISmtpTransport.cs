using System.Net;

namespace WorkDesk.Services.Mail;

public sealed record SmtpConnectionOptions(
    string Host,
    int Port,
    bool UseSsl,
    bool UseStartTls,
    string Username,
    string Password,
    string FromAddress,
    string FromName)
{
    public IPAddress? ApprovedAddress { get; init; }

    public override string ToString() =>
        $"SmtpConnectionOptions {{ Host = {Host}, Port = {Port}, UseSsl = {UseSsl}, UseStartTls = {UseStartTls}, FromAddress = {FromAddress}, FromName = {FromName} }}";
}

public sealed record SmtpMessage(
    IReadOnlyList<string> To,
    IReadOnlyList<string> Cc,
    IReadOnlyList<string> Bcc,
    string Subject,
    string Html,
    string? Text,
    string? ReplyTo);

public interface ISmtpTransport
{
    Task SendAsync(SmtpConnectionOptions options, SmtpMessage message, CancellationToken cancellationToken);
}
