using WorkDesk.Core.Entities;

namespace WorkDesk.Core.Interfaces;

public interface IDatabaseReadiness
{
    Task<bool> IsReadyAsync(CancellationToken cancellationToken);
}

public interface IUserRepository
{
    Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken);

    Task AddAsync(User user, CancellationToken cancellationToken);
}

public interface IDeviceRepository
{
    Task<Device?> FindByIdAsync(Guid id, CancellationToken cancellationToken);

    Task AddAsync(Device device, CancellationToken cancellationToken);
}
