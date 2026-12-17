using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Services.Devices;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class DeviceServiceTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 17, 11, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task Enroll_and_list_are_scoped_to_the_current_user()
    {
        using var database = TestSupport.CreateDatabase();
        var time = new FixedTimeProvider(Start);
        var service = new DeviceService(database, time);
        var userId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        database.Users.AddRange(
            new User { Id = userId, Email = "a@example.com", PasswordHash = "hash", CreatedAt = Start },
            new User { Id = otherUserId, Email = "b@example.com", PasswordHash = "hash", CreatedAt = Start });
        await database.SaveChangesAsync();

        var enrolled = await service.EnrollAsync(userId, "  Workstation  ", CancellationToken.None);
        await service.EnrollAsync(otherUserId, "Other workstation", CancellationToken.None);

        enrolled.Name.Should().Be("Workstation");
        enrolled.CreatedAt.Should().Be(Start);
        enrolled.LastSeenAt.Should().Be(Start);
        enrolled.RevokedAt.Should().BeNull();

        var listed = await service.ListAsync(userId, CancellationToken.None);
        listed.Should().ContainSingle(device => device.Id == enrolled.Id);
        (await service.ListAsync(Guid.NewGuid(), CancellationToken.None)).Should().BeEmpty();
    }

    [Fact]
    public async Task Enroll_rejects_blank_names_and_missing_users()
    {
        using var database = TestSupport.CreateDatabase();
        var service = new DeviceService(database, new FixedTimeProvider(Start));

        var blank = () => service.EnrollAsync(Guid.NewGuid(), "   ", CancellationToken.None);
        await blank.Should().ThrowAsync<DomainValidationException>();
        var missingUser = () => service.EnrollAsync(Guid.NewGuid(), "Laptop", CancellationToken.None);
        await missingUser.Should().ThrowAsync<EntityNotFoundException>();
    }

    [Fact]
    public async Task Revoke_sets_revoked_at_and_revokes_active_refresh_tokens_for_that_device()
    {
        using var database = TestSupport.CreateDatabase();
        var time = new FixedTimeProvider(Start);
        var service = new DeviceService(database, time);
        var userId = Guid.NewGuid();
        var device = new Device { Id = Guid.NewGuid(), UserId = userId, Name = "Laptop", CreatedAt = Start };
        var otherDevice = new Device { Id = Guid.NewGuid(), UserId = userId, Name = "Phone", CreatedAt = Start };
        var activeToken = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            DeviceId = device.Id,
            TokenHash = new string('a', 64),
            CreatedAt = Start,
            ExpiresAt = Start.AddDays(14),
        };
        var otherDeviceToken = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            DeviceId = otherDevice.Id,
            TokenHash = new string('b', 64),
            CreatedAt = Start,
            ExpiresAt = Start.AddDays(14),
        };
        database.Devices.AddRange(device, otherDevice);
        database.RefreshTokens.AddRange(activeToken, otherDeviceToken);
        await database.SaveChangesAsync();
        time.UtcNow = Start.AddHours(1);

        await service.RevokeAsync(userId, device.Id, CancellationToken.None);

        (await database.Devices.SingleAsync(candidate => candidate.Id == device.Id)).RevokedAt.Should().Be(time.UtcNow);
        (await database.Devices.SingleAsync(candidate => candidate.Id == otherDevice.Id)).RevokedAt.Should().BeNull();
        (await database.RefreshTokens.SingleAsync(token => token.Id == activeToken.Id)).RevokedAt.Should().Be(time.UtcNow);
        (await database.RefreshTokens.SingleAsync(token => token.Id == otherDeviceToken.Id)).RevokedAt.Should().BeNull();
    }

    [Fact]
    public async Task Revoke_returns_not_found_for_another_users_device()
    {
        using var database = TestSupport.CreateDatabase();
        var service = new DeviceService(database, new FixedTimeProvider(Start));
        var ownerId = Guid.NewGuid();
        var device = new Device { Id = Guid.NewGuid(), UserId = ownerId, Name = "Laptop", CreatedAt = Start };
        database.Devices.Add(device);
        await database.SaveChangesAsync();

        var act = () => service.RevokeAsync(Guid.NewGuid(), device.Id, CancellationToken.None);

        await act.Should().ThrowAsync<EntityNotFoundException>();
        (await database.Devices.SingleAsync()).RevokedAt.Should().BeNull();
    }
}
