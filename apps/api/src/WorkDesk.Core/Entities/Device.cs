namespace WorkDesk.Core.Entities;

public sealed class Device
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? DeletedAt { get; set; }

    public User? User { get; set; }
}
