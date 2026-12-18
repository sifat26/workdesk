namespace WorkDesk.Core.Entities;

public sealed class SharedDocument
{
    public Guid Id { get; set; }

    public string Slug { get; set; } = string.Empty;

    public Guid OwnerUserId { get; set; }

    public string Ciphertext { get; set; } = string.Empty;

    public string Iv { get; set; } = string.Empty;

    public string Algorithm { get; set; } = "AES-256-GCM";

    public bool HasPasscode { get; set; }

    public string Label { get; set; } = "Encrypted document";

    public DateTimeOffset? ExpiresAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public bool IsRevoked { get; set; }
}
