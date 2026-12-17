using System.Security.Cryptography;
using System.Text;
using FluentAssertions;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using WorkDesk.Core.Contracts;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;
using WorkDesk.Services.Auth;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class AuthServiceTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 17, 10, 0, 0, TimeSpan.Zero);

    private static (AuthService Service, WorkDeskDbContext Database, FixedTimeProvider Time, IAccessTokenService Tokens)
        CreateService()
    {
        var database = TestSupport.CreateDatabase();
        var time = new FixedTimeProvider(Start);
        var tokens = Substitute.For<IAccessTokenService>();
        tokens.Issue(Arg.Any<Guid>(), Arg.Any<string>(), Arg.Any<Guid>())
            .Returns(_ => new AccessToken($"access-{Guid.NewGuid():N}", time.UtcNow.AddMinutes(15)));
        var service = new AuthService(
            database,
            new PasswordHasher<User>(),
            tokens,
            TestSupport.CreateJwtSettings(),
            time);
        return (service, database, time, tokens);
    }

    private static string Hash(string rawToken) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken))).ToLowerInvariant();

    [Fact]
    public async Task Register_creates_user_device_and_hashed_refresh_token()
    {
        var (service, database, time, _) = CreateService();

        var session = await service.RegisterAsync(
            "User@Example.com",
            "correct horse battery staple",
            "Laptop",
            CancellationToken.None);

        session.Email.Should().Be("user@example.com");
        session.DeviceName.Should().Be("Laptop");
        session.AccessTokenExpiresAt.Should().Be(time.UtcNow.AddMinutes(15));
        session.RefreshTokenExpiresAt.Should().Be(time.UtcNow.AddDays(14));

        var user = await database.Users.SingleAsync();
        user.Email.Should().Be("user@example.com");
        user.PasswordHash.Should().NotBe("correct horse battery staple");
        new PasswordHasher<User>()
            .VerifyHashedPassword(user, user.PasswordHash, "correct horse battery staple")
            .Should().Be(PasswordVerificationResult.Success);
        user.VaultKdfSalt.Should().BeNull();

        var device = await database.Devices.SingleAsync();
        device.UserId.Should().Be(user.Id);
        device.Name.Should().Be("Laptop");
        device.LastSeenAt.Should().Be(Start);
        device.RevokedAt.Should().BeNull();

        var refreshToken = await database.RefreshTokens.SingleAsync();
        refreshToken.UserId.Should().Be(user.Id);
        refreshToken.DeviceId.Should().Be(device.Id);
        refreshToken.TokenHash.Should().HaveLength(64);
        refreshToken.TokenHash.Should().Be(Hash(session.RefreshToken));
        refreshToken.RevokedAt.Should().BeNull();
        refreshToken.ReplacedByTokenId.Should().BeNull();
    }

    [Fact]
    public async Task Register_rejects_duplicate_email_case_insensitively()
    {
        var (service, _, _, _) = CreateService();
        await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);

        var act = () => service.RegisterAsync("USER@example.com", "password", "Phone", CancellationToken.None);

        await act.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task Login_verifies_password_and_enrolls_or_reuses_devices()
    {
        var (service, database, time, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);

        var initialDeviceId = registered.DeviceId;
        time.UtcNow = Start.AddMinutes(5);
        var reused = await service.LoginAsync(
            "USER@example.com",
            "password",
            initialDeviceId,
            "Laptop Renamed",
            CancellationToken.None);

        reused.DeviceId.Should().Be(initialDeviceId);
        reused.DeviceName.Should().Be("Laptop Renamed");
        (await database.Devices.CountAsync()).Should().Be(1);
        var reusedDevice = await database.Devices.SingleAsync();
        reusedDevice.LastSeenAt.Should().Be(time.UtcNow);
        reusedDevice.Name.Should().Be("Laptop Renamed");

        var enrolled = await service.LoginAsync(
            "user@example.com",
            "password",
            null,
            "Phone",
            CancellationToken.None);

        enrolled.DeviceId.Should().NotBe(initialDeviceId);
        (await database.Devices.CountAsync()).Should().Be(2);
        (await database.RefreshTokens.CountAsync()).Should().Be(3);
    }

    [Fact]
    public async Task Login_rejects_invalid_credentials_without_leaking_email_existence()
    {
        var (service, database, _, _) = CreateService();
        await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);

        var wrongPassword = () => service.LoginAsync(
            "user@example.com",
            "wrong-password",
            null,
            "Laptop",
            CancellationToken.None);
        var unknownEmail = () => service.LoginAsync(
            "missing@example.com",
            "password",
            null,
            "Laptop",
            CancellationToken.None);

        (await wrongPassword.Should().ThrowAsync<UnauthorizedException>())
            .Which.Message.Should().Be("Invalid credentials.");
        (await unknownEmail.Should().ThrowAsync<UnauthorizedException>())
            .Which.Message.Should().Be("Invalid credentials.");
        (await database.RefreshTokens.CountAsync()).Should().Be(1);
    }

    [Fact]
    public async Task Login_rejects_revoked_device_id()
    {
        var (service, database, _, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);
        var device = await database.Devices.SingleAsync(candidate => candidate.Id == registered.DeviceId);
        device.RevokedAt = Start;
        await database.SaveChangesAsync();

        var act = () => service.LoginAsync(
            "user@example.com",
            "password",
            registered.DeviceId,
            null,
            CancellationToken.None);

        await act.Should().ThrowAsync<UnauthorizedException>();
    }

    [Fact]
    public async Task Refresh_rotates_token_and_revokes_previous_token()
    {
        var (service, database, time, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);
        time.UtcNow = Start.AddMinutes(1);

        var refreshed = await service.RefreshAsync(registered.RefreshToken, CancellationToken.None);

        refreshed.RefreshToken.Should().NotBe(registered.RefreshToken);
        refreshed.DeviceId.Should().Be(registered.DeviceId);
        refreshed.RefreshTokenExpiresAt.Should().Be(time.UtcNow.AddDays(14));
        var tokens = await database.RefreshTokens.OrderBy(token => token.CreatedAt).ToListAsync();
        tokens.Should().HaveCount(2);
        var oldToken = tokens[0];
        var newToken = tokens[1];
        oldToken.RevokedAt.Should().Be(time.UtcNow);
        oldToken.ReplacedByTokenId.Should().Be(newToken.Id);
        newToken.RevokedAt.Should().BeNull();
        newToken.TokenHash.Should().Be(Hash(refreshed.RefreshToken));
        (await database.Devices.SingleAsync()).LastSeenAt.Should().Be(time.UtcNow);
    }

    [Fact]
    public async Task Refresh_reuse_detection_revokes_all_active_device_tokens()
    {
        var (service, database, time, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);
        time.UtcNow = Start.AddMinutes(1);
        var rotated = await service.RefreshAsync(registered.RefreshToken, CancellationToken.None);
        time.UtcNow = Start.AddMinutes(2);

        var act = () => service.RefreshAsync(registered.RefreshToken, CancellationToken.None);

        await act.Should().ThrowAsync<UnauthorizedException>();
        var tokens = await database.RefreshTokens.ToListAsync();
        tokens.Should().HaveCount(2);
        tokens.Should().OnlyContain(token => token.RevokedAt != null);
        var newest = await database.RefreshTokens.SingleAsync(token => token.TokenHash == Hash(rotated.RefreshToken));
        newest.RevokedAt.Should().Be(time.UtcNow);
    }

    [Fact]
    public async Task Refresh_rejects_expired_and_revoked_device_tokens()
    {
        var (service, database, time, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);
        time.UtcNow = Start.AddDays(15);

        var expired = () => service.RefreshAsync(registered.RefreshToken, CancellationToken.None);
        await expired.Should().ThrowAsync<UnauthorizedException>();

        var device = await database.Devices.SingleAsync();
        device.RevokedAt = time.UtcNow;
        await database.SaveChangesAsync();
        var revokedDevice = () => service.RefreshAsync(registered.RefreshToken, CancellationToken.None);
        await revokedDevice.Should().ThrowAsync<UnauthorizedException>();
    }

    [Fact]
    public async Task Logout_revokes_current_refresh_token_idempotently()
    {
        var (service, database, time, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);
        time.UtcNow = Start.AddMinutes(3);

        await service.LogoutAsync(registered.UserId, registered.RefreshToken, CancellationToken.None);
        await service.LogoutAsync(registered.UserId, registered.RefreshToken, CancellationToken.None);

        var token = await database.RefreshTokens.SingleAsync();
        token.RevokedAt.Should().Be(time.UtcNow);
    }

    [Fact]
    public async Task GetMe_reports_vault_bootstrap_state()
    {
        var (service, database, _, _) = CreateService();
        var registered = await service.RegisterAsync("user@example.com", "password", "Laptop", CancellationToken.None);

        var before = await service.GetMeAsync(registered.UserId, registered.DeviceId, CancellationToken.None);
        before.HasVaultBootstrap.Should().BeFalse();

        var user = await database.Users.SingleAsync();
        user.VaultKdfSalt = "salt";
        user.VaultKdfParamsJson = "{}";
        user.EncryptedVaultKeyJson = "{}";
        await database.SaveChangesAsync();

        var after = await service.GetMeAsync(registered.UserId, registered.DeviceId, CancellationToken.None);
        after.HasVaultBootstrap.Should().BeTrue();
        after.Email.Should().Be("user@example.com");
        after.DeviceId.Should().Be(registered.DeviceId);
    }
}
