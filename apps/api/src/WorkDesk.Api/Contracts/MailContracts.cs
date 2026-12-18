namespace WorkDesk.Api.Contracts;

public sealed record MailStatusResponse(
    bool ServerSmtpConfigured,
    bool UserAllowedForServerSmtp,
    bool AllowCustomSmtp,
    int MaxHtmlBytes,
    int MaxRequestsPerMinute);

public sealed record CustomSmtpRequest(
    string? Host,
    int? Port,
    bool? UseSsl,
    bool? UseStartTls,
    string? Username,
    string? Password,
    string? FromAddress,
    string? FromName)
{
    public override string ToString() => "CustomSmtpRequest { Credentials = [redacted] }";
}

public sealed record SendMailRequest(
    IReadOnlyList<string>? To,
    IReadOnlyList<string>? Cc,
    IReadOnlyList<string>? Bcc,
    string? Subject,
    string? Html,
    string? Text,
    string? ReplyTo,
    CustomSmtpRequest? CustomSmtp);

public sealed record SendMailResponse(bool Sent);
