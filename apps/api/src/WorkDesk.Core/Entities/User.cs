namespace WorkDesk.Core.Entities;

public sealed class User
{
    public Guid Id { get; set; }

    public string Email { get; set; } = string.Empty;

    public string PasswordHash { get; set; } = string.Empty;

    public string? VaultKdfSalt { get; set; }

    public string? VaultKdfParamsJson { get; set; }

    public string? EncryptedVaultKeyJson { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? DeletedAt { get; set; }

    public ICollection<Device> Devices { get; set; } = new List<Device>();

    public ICollection<RefreshToken> RefreshTokens { get; set; } = new List<RefreshToken>();

    public ICollection<VaultItem> VaultItems { get; set; } = new List<VaultItem>();

    public ICollection<SharedDocument> SharedDocuments { get; set; } = new List<SharedDocument>();
}
