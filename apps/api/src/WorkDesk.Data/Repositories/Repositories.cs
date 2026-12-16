using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Interfaces;

namespace WorkDesk.Data.Repositories;

public sealed class UserRepository(WorkDeskDbContext context) : IUserRepository
{
    public Task<User?> FindByIdAsync(Guid id, CancellationToken cancellationToken) =>
        context.Users.SingleOrDefaultAsync(user => user.Id == id, cancellationToken);

    public async Task AddAsync(User user, CancellationToken cancellationToken)
    {
        await context.Users.AddAsync(user, cancellationToken);
        await context.SaveChangesAsync(cancellationToken);
    }
}

public sealed class DeviceRepository(WorkDeskDbContext context) : IDeviceRepository
{
    public Task<Device?> FindByIdAsync(Guid id, CancellationToken cancellationToken) =>
        context.Devices.SingleOrDefaultAsync(device => device.Id == id, cancellationToken);

    public async Task AddAsync(Device device, CancellationToken cancellationToken)
    {
        await context.Devices.AddAsync(device, cancellationToken);
        await context.SaveChangesAsync(cancellationToken);
    }
}
