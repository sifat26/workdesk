using System.Globalization;
using Microsoft.Extensions.Configuration;

namespace WorkDesk.Services.Mail;

public sealed record MailSettings
{
    public const int DefaultPort = 587;
    public const int DefaultMaxRequestsPerMinute = 10;
    public const int DefaultMaxHtmlBytes = 524288;
    public const int MaxHtmlBytesLimit = 10 * 1024 * 1024;
    public const int MaxRequestsPerMinuteLimit = 10000;

    public string Host { get; init; } = string.Empty;

    public string Username { get; init; } = string.Empty;

    public string Password { get; init; } = string.Empty;

    public string FromAddress { get; init; } = string.Empty;

    public string FromName { get; init; } = "WorkDesk";

    public IReadOnlyList<string> AllowedSenders { get; init; } = Array.Empty<string>();

    public int Port { get; init; } = DefaultPort;

    public bool UseSsl { get; init; }

    public bool UseStartTls { get; init; } = true;

    public int MaxRequestsPerMinute { get; init; } = DefaultMaxRequestsPerMinute;

    public int MaxHtmlBytes { get; init; } = DefaultMaxHtmlBytes;

    public bool AllowCustomSmtp { get; init; } = true;

    public bool ServerSmtpConfigured =>
        !string.IsNullOrWhiteSpace(Host) && MailValidation.IsValidEmail(FromAddress);

    public static MailSettings Load(IConfiguration configuration)
    {
        var section = configuration.GetSection("Mail");
        var fromName = section["FromName"];
        if (string.IsNullOrWhiteSpace(fromName)) fromName = "WorkDesk";

        return new MailSettings
        {
            Host = (section["Host"] ?? string.Empty).Trim(),
            Username = section["Username"] ?? string.Empty,
            Password = section["Password"] ?? string.Empty,
            FromAddress = (section["FromAddress"] ?? string.Empty).Trim(),
            FromName = fromName,
            AllowedSenders = LoadAllowedSenders(section),
            Port = ParsePort(section["Port"]),
            UseSsl = ParseBool(section["UseSsl"], false),
            UseStartTls = ParseBool(section["UseStartTls"], true),
            MaxRequestsPerMinute = ParsePositiveInt(
                section["MaxRequestsPerMinute"],
                DefaultMaxRequestsPerMinute,
                MaxRequestsPerMinuteLimit),
            MaxHtmlBytes = ParsePositiveInt(
                section["MaxHtmlBytes"],
                DefaultMaxHtmlBytes,
                MaxHtmlBytesLimit),
            AllowCustomSmtp = ParseBool(section["AllowCustomSmtp"], true),
        };
    }

    private static IReadOnlyList<string> LoadAllowedSenders(IConfigurationSection section)
    {
        var children = section.GetSection("AllowedSenders").GetChildren()
            .Select(child => child.Value)
            .Where(value => !string.IsNullOrWhiteSpace(value))
            .Select(value => value!.Trim())
            .ToList();
        if (children.Count > 0) return children;

        var raw = section["AllowedSenders"];
        if (!string.IsNullOrWhiteSpace(raw))
        {
            return raw.Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Where(value => value.Length > 0)
                .ToList();
        }

        return Array.Empty<string>();
    }

    private static int ParsePort(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return DefaultPort;
        if (int.TryParse(value.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var port)
            && port is >= 1 and <= 65535)
            return port;
        return DefaultPort;
    }

    private static bool ParseBool(string? value, bool defaultValue)
    {
        if (string.IsNullOrWhiteSpace(value)) return defaultValue;
        return bool.TryParse(value.Trim(), out var parsed) ? parsed : defaultValue;
    }

    private static int ParsePositiveInt(string? value, int defaultValue, int maxValue)
    {
        if (string.IsNullOrWhiteSpace(value)) return defaultValue;
        if (!long.TryParse(value.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var parsed)
            || parsed <= 0)
            return defaultValue;
        return (int)Math.Min(parsed, maxValue);
    }

    public override string ToString() =>
        $"MailSettings {{ Host = {Host}, Port = {Port}, UseSsl = {UseSsl}, UseStartTls = {UseStartTls}, FromAddress = {FromAddress}, FromName = {FromName}, AllowCustomSmtp = {AllowCustomSmtp}, MaxRequestsPerMinute = {MaxRequestsPerMinute}, MaxHtmlBytes = {MaxHtmlBytes} }}";
}
