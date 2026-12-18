using System.Net;
using System.Net.Mail;
using System.Net.Sockets;
using System.Text;
using WorkDesk.Core.Exceptions;

namespace WorkDesk.Services.Mail;

internal static class MailValidation
{
    private const int MaxEmailLength = 320;
    private const int MaxSubjectLength = 500;
    private const int MaxFromNameLength = 256;
    private const int MaxUsernameLength = 320;

    public static bool IsValidEmail(string? value)
    {
        if (string.IsNullOrEmpty(value) || value.Length > MaxEmailLength) return false;
        if (ContainsWhitespaceOrControl(value)) return false;
        if (!MailAddress.TryCreate(value, out var address)) return false;
        if (!string.Equals(address.Address, value, StringComparison.Ordinal)) return false;
        if (!string.IsNullOrEmpty(address.DisplayName)) return false;

        var atIndex = value.LastIndexOf('@');
        if (atIndex <= 0 || atIndex == value.Length - 1) return false;
        var local = value[..atIndex];
        var domain = value[(atIndex + 1)..];
        if (local.StartsWith('.') || local.EndsWith('.') || local.Contains("..", StringComparison.Ordinal))
            return false;
        if (!domain.Contains(".", StringComparison.Ordinal)
            || domain.StartsWith('.')
            || domain.EndsWith('.')
            || domain.Contains("..", StringComparison.Ordinal))
            return false;
        return Uri.CheckHostName(domain) == UriHostNameType.Dns;
    }

    public static string RequireValidEmail(string? value, string errorMessage)
    {
        if (!IsValidEmail(value)) throw new DomainValidationException(errorMessage);
        return value!;
    }

    public static string ValidateSubject(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new DomainValidationException("Subject is required.");
        if (value.Length > MaxSubjectLength)
            throw new DomainValidationException("Subject is too long.");
        if (value.Any(char.IsControl))
            throw new DomainValidationException("Subject contains invalid characters.");
        return value;
    }

    public static string ValidateFromName(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new DomainValidationException("Sender name is required.");
        var trimmed = value.Trim();
        if (trimmed.Length > MaxFromNameLength)
            throw new DomainValidationException("Sender name is too long.");
        if (trimmed.Any(char.IsControl))
            throw new DomainValidationException("Sender name contains invalid characters.");
        return trimmed;
    }

    public static string ValidateUsername(string? value)
    {
        if (string.IsNullOrEmpty(value)) return string.Empty;
        if (value.Length > MaxUsernameLength)
            throw new DomainValidationException("SMTP username is too long.");
        if (value.Any(char.IsControl))
            throw new DomainValidationException("SMTP username contains invalid characters.");
        return value;
    }

    public static string ValidateReplyTo(string? value)
    {
        if (string.IsNullOrEmpty(value))
            throw new DomainValidationException("Reply-to email address is invalid.");
        return RequireValidEmail(value, "Reply-to email address is invalid.");
    }

    public static string ValidateHtml(string? html, int maxBytes)
    {
        if (html is null)
            throw new DomainValidationException("HTML body is required.");
        if (Encoding.UTF8.GetByteCount(html) > maxBytes)
            throw new DomainValidationException("HTML body exceeds the maximum size.");
        return html;
    }

    public static bool ContainsWhitespaceOrControl(string value) =>
        value.Any(c => char.IsWhiteSpace(c) || char.IsControl(c) || c == '\r' || c == '\n');

    public static bool IsBlockedAddress(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
            address = address.MapToIPv4();

        if (address.AddressFamily == AddressFamily.InterNetwork)
        {
            var octets = address.GetAddressBytes();
            return octets[0] == 0
                || octets[0] == 10
                || octets[0] == 127
                || (octets[0] == 100 && octets[1] >= 64 && octets[1] <= 127)
                || (octets[0] == 169 && octets[1] == 254)
                || (octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31)
                || (octets[0] == 192 && octets[1] == 0 && octets[2] == 0)
                || (octets[0] == 192 && octets[1] == 0 && octets[2] == 2)
                || (octets[0] == 192 && octets[1] == 168)
                || (octets[0] == 192 && octets[1] == 88 && octets[2] == 99)
                || (octets[0] == 198 && (octets[1] == 18 || octets[1] == 19))
                || (octets[0] == 198 && octets[1] == 51 && octets[2] == 100)
                || (octets[0] == 203 && octets[1] == 0 && octets[2] == 113)
                || octets[0] >= 224;
        }

        if (address.AddressFamily == AddressFamily.InterNetworkV6)
        {
            var octets = address.GetAddressBytes();
            if (address.Equals(IPAddress.IPv6Any) || IPAddress.IsLoopback(address)) return true;
            if ((octets[0] & 0xFE) == 0xFC) return true;
            if (octets[0] == 0xFE && (octets[1] & 0xC0) >= 0x80) return true;
            if (octets[0] == 0xFF) return true;
            if (octets[0] == 0x20 && octets[1] == 0x01 && octets[2] == 0x0D && octets[3] == 0xB8) return true;
            // Transition mechanisms can route embedded private IPv4 destinations.
            if (octets[0] == 0x20 && octets[1] == 0x02) return true;
            if (octets[0] == 0x20 && octets[1] == 0x01 && octets[2] == 0 && octets[3] == 0) return true;
            if ((octets[0] & 0xE0) != 0x20) return true;
            return false;
        }

        return true;
    }
}
