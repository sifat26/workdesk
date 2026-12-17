using Microsoft.EntityFrameworkCore;
using WorkDesk.Data;
using WorkDesk.Services.Auth;

namespace WorkDesk.UnitTests;

internal sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
{
    public DateTimeOffset UtcNow { get; set; } = now;

    public override DateTimeOffset GetUtcNow() => UtcNow;
}

internal static class TestSupport
{
    public const string SigningKey = "unit-test-signing-key-at-least-32-bytes-long";

    public static WorkDeskDbContext CreateDatabase() =>
        new(new DbContextOptionsBuilder<WorkDeskDbContext>()
            .UseInMemoryDatabase($"workdesk-unit-{Guid.NewGuid():N}")
            .Options);

    public static JwtSettings CreateJwtSettings() =>
        new()
        {
            Issuer = "WorkDesk.UnitTests",
            Audience = "WorkDesk.UnitTests.Clients",
            SigningKey = SigningKey,
            AccessTokenMinutes = 15,
            RefreshTokenDays = 14,
            RequireHttpsCookie = false,
        };
}
