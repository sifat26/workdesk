using System.Globalization;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace WorkDesk.Services.Auth;

public sealed record JwtSettings
{
    public required string Issuer { get; init; }

    public required string Audience { get; init; }

    public required string SigningKey { get; init; }

    public int AccessTokenMinutes { get; init; } = 15;

    public int RefreshTokenDays { get; init; } = 14;

    public bool RequireHttpsCookie { get; init; }

    public static JwtSettings Load(IConfiguration configuration, IHostEnvironment environment)
    {
        var issuer = configuration["Jwt:Issuer"];
        if (string.IsNullOrWhiteSpace(issuer)) throw new InvalidOperationException("Invalid Jwt:Issuer.");

        var audience = configuration["Jwt:Audience"];
        if (string.IsNullOrWhiteSpace(audience)) throw new InvalidOperationException("Invalid Jwt:Audience.");

        var signingKey = configuration["Jwt:SigningKey"];
        if (string.IsNullOrWhiteSpace(signingKey) || Encoding.UTF8.GetByteCount(signingKey) < 32)
            throw new InvalidOperationException("Invalid Jwt:SigningKey.");

        var accessValue = configuration["Jwt:AccessTokenMinutes"] ?? "15";
        if (!int.TryParse(accessValue, NumberStyles.None, CultureInfo.InvariantCulture, out var accessMinutes)
            || accessMinutes is < 1 or > 1440)
            throw new InvalidOperationException("Invalid Jwt:AccessTokenMinutes.");

        var refreshValue = configuration["Jwt:RefreshTokenDays"] ?? "14";
        if (!int.TryParse(refreshValue, NumberStyles.None, CultureInfo.InvariantCulture, out var refreshDays)
            || refreshDays is < 1 or > 365)
            throw new InvalidOperationException("Invalid Jwt:RefreshTokenDays.");

        var secureDefault = !environment.IsDevelopment()
            && !environment.IsEnvironment("Testing");
        var secureValue = configuration["Jwt:RequireHttpsCookie"] ?? (secureDefault ? "true" : "false");
        var trimmedSecureValue = secureValue.Trim();
        if (!bool.TryParse(trimmedSecureValue, out var requireHttpsCookie)
            || trimmedSecureValue is not ("true" or "false" or "True" or "False"))
            throw new InvalidOperationException("Invalid Jwt:RequireHttpsCookie.");

        return new JwtSettings
        {
            Issuer = issuer,
            Audience = audience,
            SigningKey = signingKey,
            AccessTokenMinutes = accessMinutes,
            RefreshTokenDays = refreshDays,
            RequireHttpsCookie = requireHttpsCookie,
        };
    }
}
