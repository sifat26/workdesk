using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;

namespace WorkDesk.Services.Devices;

public sealed record DeviceResult(
    Guid Id,
    string Name,
    DateTimeOffset CreatedAt,
    DateTimeOffset? LastSeenAt,
    DateTimeOffset? RevokedAt);

public sealed class DeviceService(WorkDeskDbContext database, TimeProvider timeProvider)
{
    private const int MaxDeviceNameLength = 128;

    public async Task<IReadOnlyList<DeviceResult>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var devices = await database.Devices
            .Where(device => device.UserId == userId)
            .OrderBy(device => device.CreatedAt)
            .ThenBy(device => device.Id)
            .ToListAsync(cancellationToken);
        return devices.Select(ToResult).ToList();
    }

    public async Task<DeviceResult> EnrollAsync(Guid userId, string deviceName, CancellationToken cancellationToken)
    {
        var normalizedName = ValidateDeviceName(deviceName);
        var userExists = await database.Users.AnyAsync(user => user.Id == userId, cancellationToken);
        if (!userExists) throw new EntityNotFoundException("User not found.");

        var now = timeProvider.GetUtcNow();
        var device = new Device
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = normalizedName,
            CreatedAt = now,
            LastSeenAt = now,
        };
        database.Devices.Add(device);
        await database.SaveChangesAsync(cancellationToken);
        return ToResult(device);
    }

    public async Task RevokeAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken)
    {
        var device = await database.Devices.SingleOrDefaultAsync(
            candidate => candidate.Id == deviceId && candidate.UserId == userId,
            cancellationToken);
        if (device is null) throw new EntityNotFoundException("Device not found.");

        var now = timeProvider.GetUtcNow();
        device.RevokedAt ??= now;
        var activeTokens = await database.RefreshTokens
            .Where(token => token.DeviceId == device.Id && token.UserId == userId && token.RevokedAt == null)
            .ToListAsync(cancellationToken);
        foreach (var token in activeTokens)
            token.RevokedAt = now;
        await database.SaveChangesAsync(cancellationToken);
    }

    private static DeviceResult ToResult(Device device) =>
        new(device.Id, device.Name, device.CreatedAt, device.LastSeenAt, device.RevokedAt);

    private static string ValidateDeviceName(string? deviceName)
    {
        if (string.IsNullOrWhiteSpace(deviceName))
            throw new DomainValidationException("Device name is required.");
        var trimmed = deviceName.Trim();
        if (trimmed.Length > MaxDeviceNameLength)
            throw new DomainValidationException("Device name must be at most 128 characters.");
        return trimmed;
    }
}
