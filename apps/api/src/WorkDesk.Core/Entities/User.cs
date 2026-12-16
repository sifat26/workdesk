namespace WorkDesk.Core.Entities;

public sealed class User
{
    public Guid Id { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? DeletedAt { get; set; }

    public ICollection<Device> Devices { get; set; } = new List<Device>();
}
