using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Contracts;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;

namespace WorkDesk.Services.Auth;

public sealed record AuthSession(
    string AccessToken,
    DateTimeOffset AccessTokenExpiresAt,
    string RefreshToken,
    DateTimeOffset RefreshTokenExpiresAt,
    Guid UserId,
    string Email,
    Guid DeviceId,
    string DeviceName);

public sealed record MeResult(
    Guid UserId,
    string Email,
    Guid DeviceId,
    bool HasVaultBootstrap);

public sealed class AuthService(
    WorkDeskDbContext database,
    IPasswordHasher<User> passwordHasher,
    IAccessTokenService accessTokens,
    JwtSettings jwtSettings,
    TimeProvider timeProvider)
{
    private const int MaxEmailLength = 320;
    private const int MaxDeviceNameLength = 128;
    private const int MaxPasswordLength = 1024;

    private static readonly string DummyPasswordHash = new PasswordHasher<User>().HashPassword(
        new User { Email = "dummy@example.invalid", PasswordHash = string.Empty },
        "workdesk-dummy-password-not-used-for-real-accounts");

    public async Task<AuthSession> RegisterAsync(
        string? email,
        string? password,
        string? deviceName,
        CancellationToken cancellationToken)
    {
        var normalizedEmail = NormalizeEmail(email ?? string.Empty);
        if (!IsValidEmail(normalizedEmail))
            throw new DomainValidationException("A valid email address is required.");
        if (string.IsNullOrEmpty(password) || password.Length > MaxPasswordLength)
            throw new DomainValidationException("Password is required and must be at most 1024 characters.");
        var normalizedDeviceName = ValidateDeviceName(deviceName);

        if (await database.Users.AnyAsync(user => user.Email == normalizedEmail, cancellationToken))
            throw new ConflictException("Email is already registered.");

        var now = timeProvider.GetUtcNow();
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = normalizedEmail,
            PasswordHash = string.Empty,
            CreatedAt = now,
        };
        user.PasswordHash = passwordHasher.HashPassword(user, password);

        var device = new Device
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Name = normalizedDeviceName,
            CreatedAt = now,
            LastSeenAt = now,
        };

        var (refreshTokenEntity, rawRefreshToken) = CreateRefreshToken(user.Id, device.Id, now);

        database.Users.Add(user);
        database.Devices.Add(device);
        database.RefreshTokens.Add(refreshTokenEntity);
        await database.SaveChangesAsync(cancellationToken);

        return CreateSession(user, device, refreshTokenEntity, rawRefreshToken);
    }

    public async Task<AuthSession> LoginAsync(
        string? email,
        string? password,
        Guid? deviceId,
        string? deviceName,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password))
            throw new UnauthorizedException("Invalid credentials.");

        var normalizedEmail = email.Trim().ToLowerInvariant();
        var user = await database.Users.SingleOrDefaultAsync(
            candidate => candidate.Email == normalizedEmail,
            cancellationToken);

        if (user is null)
        {
            passwordHasher.VerifyHashedPassword(new User(), DummyPasswordHash, password);
            throw new UnauthorizedException("Invalid credentials.");
        }

        var verification = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, password);
        if (verification == PasswordVerificationResult.Failed)
            throw new UnauthorizedException("Invalid credentials.");

        var now = timeProvider.GetUtcNow();
        if (verification == PasswordVerificationResult.SuccessRehashNeeded)
            user.PasswordHash = passwordHasher.HashPassword(user, password);

        Device device;
        if (deviceId.HasValue)
        {
            var existingDevice = await database.Devices.SingleOrDefaultAsync(
                candidate => candidate.Id == deviceId.Value && candidate.UserId == user.Id,
                cancellationToken);
            if (existingDevice is null || existingDevice.RevokedAt is not null)
                throw new UnauthorizedException("Invalid credentials.");
            if (!string.IsNullOrWhiteSpace(deviceName))
                existingDevice.Name = ValidateDeviceName(deviceName);
            existingDevice.LastSeenAt = now;
            device = existingDevice;
        }
        else
        {
            var normalizedDeviceName = ValidateDeviceName(deviceName);
            device = new Device
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                Name = normalizedDeviceName,
                CreatedAt = now,
                LastSeenAt = now,
            };
            database.Devices.Add(device);
        }

        var (refreshTokenEntity, rawRefreshToken) = CreateRefreshToken(user.Id, device.Id, now);
        database.RefreshTokens.Add(refreshTokenEntity);
        await database.SaveChangesAsync(cancellationToken);

        return CreateSession(user, device, refreshTokenEntity, rawRefreshToken);
    }

    public async Task<AuthSession> RefreshAsync(string? rawRefreshToken, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken))
            throw new UnauthorizedException("Invalid refresh token.");

        var tokenHash = HashToken(rawRefreshToken);
        var storedToken = await database.RefreshTokens.SingleOrDefaultAsync(
            token => token.TokenHash == tokenHash,
            cancellationToken);
        if (storedToken is null)
            throw new UnauthorizedException("Invalid refresh token.");

        var now = timeProvider.GetUtcNow();
        if (storedToken.RevokedAt is not null)
        {
            var activeDeviceTokens = await database.RefreshTokens
                .Where(token => token.UserId == storedToken.UserId
                    && token.DeviceId == storedToken.DeviceId
                    && token.RevokedAt == null)
                .ToListAsync(cancellationToken);
            foreach (var token in activeDeviceTokens)
                token.RevokedAt = now;
            await database.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedException("Invalid refresh token.");
        }

        if (storedToken.ExpiresAt <= now)
            throw new UnauthorizedException("Invalid refresh token.");

        var device = await database.Devices.SingleOrDefaultAsync(
            candidate => candidate.Id == storedToken.DeviceId && candidate.UserId == storedToken.UserId,
            cancellationToken);
        if (device is null || device.RevokedAt is not null)
        {
            storedToken.RevokedAt = now;
            await database.SaveChangesAsync(cancellationToken);
            throw new UnauthorizedException("Invalid refresh token.");
        }

        var user = await database.Users.SingleOrDefaultAsync(
            candidate => candidate.Id == storedToken.UserId,
            cancellationToken);
        if (user is null)
            throw new UnauthorizedException("Invalid refresh token.");

        var (replacementEntity, rawReplacementToken) = CreateRefreshToken(user.Id, device.Id, now);
        storedToken.RevokedAt = now;
        storedToken.ReplacedByTokenId = replacementEntity.Id;
        device.LastSeenAt = now;
        database.RefreshTokens.Add(replacementEntity);
        await database.SaveChangesAsync(cancellationToken);

        return CreateSession(user, device, replacementEntity, rawReplacementToken);
    }

    public async Task LogoutAsync(Guid userId, string? rawRefreshToken, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(rawRefreshToken)) return;

        var tokenHash = HashToken(rawRefreshToken);
        var storedToken = await database.RefreshTokens.SingleOrDefaultAsync(
            token => token.TokenHash == tokenHash && token.UserId == userId,
            cancellationToken);
        if (storedToken is null || storedToken.RevokedAt is not null) return;

        storedToken.RevokedAt = timeProvider.GetUtcNow();
        await database.SaveChangesAsync(cancellationToken);
    }

    public async Task<MeResult> GetMeAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken)
    {
        var user = await database.Users.SingleOrDefaultAsync(
            candidate => candidate.Id == userId,
            cancellationToken);
        if (user is null) throw new UnauthorizedException();

        var hasVaultBootstrap = !string.IsNullOrWhiteSpace(user.VaultKdfSalt)
            && !string.IsNullOrWhiteSpace(user.VaultKdfParamsJson)
            && !string.IsNullOrWhiteSpace(user.EncryptedVaultKeyJson);
        return new MeResult(user.Id, user.Email, deviceId, hasVaultBootstrap);
    }

    private AuthSession CreateSession(
        User user,
        Device device,
        RefreshToken refreshTokenEntity,
        string rawRefreshToken)
    {
        var accessToken = accessTokens.Issue(user.Id, user.Email, device.Id);
        return new AuthSession(
            accessToken.Token,
            accessToken.ExpiresAt,
            rawRefreshToken,
            refreshTokenEntity.ExpiresAt,
            user.Id,
            user.Email,
            device.Id,
            device.Name);
    }

    private (RefreshToken Entity, string RawToken) CreateRefreshToken(Guid userId, Guid deviceId, DateTimeOffset now)
    {
        var rawToken = Convert.ToBase64String(RandomNumberGenerator.GetBytes(64))
            .Replace('+', '-')
            .Replace('/', '_')
            .TrimEnd('=');
        var tokenHash = HashToken(rawToken);
        var entity = new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            DeviceId = deviceId,
            TokenHash = tokenHash,
            CreatedAt = now,
            ExpiresAt = now.AddDays(jwtSettings.RefreshTokenDays),
        };
        return (entity, rawToken);
    }

    private static string HashToken(string rawToken) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken))).ToLowerInvariant();

    private static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    private static bool IsValidEmail(string email)
    {
        if (email.Length == 0 || email.Length > MaxEmailLength || email.Any(char.IsWhiteSpace))
            return false;
        var atIndex = email.IndexOf('@', StringComparison.Ordinal);
        return atIndex > 0 && atIndex == email.LastIndexOf('@') && atIndex < email.Length - 1;
    }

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
