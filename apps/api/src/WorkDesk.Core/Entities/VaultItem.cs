namespace WorkDesk.Core.Entities;

public sealed class VaultItem
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public string ItemType { get; set; } = string.Empty;

    public long Revision { get; set; }

    public long SyncSeq { get; set; }

    public string EnvelopeJson { get; set; } = string.Empty;

    public DateTimeOffset? DeletedAt { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
