using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NSubstitute;
using WorkDesk.Services.Auth;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class JwtSettingsTests
{
    private const string ValidKey = "valid-signing-key-with-more-than-thirty-two-bytes";

    private static IHostEnvironment Environment(string name)
    {
        var environment = Substitute.For<IHostEnvironment>();
        environment.EnvironmentName.Returns(name);
        return environment;
    }

    private static IConfiguration Configuration(params (string Key, string? Value)[] values) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values.Select(pair => new KeyValuePair<string, string?>(pair.Key, pair.Value)))
            .Build();

    private static IConfiguration ValidConfiguration() =>
        Configuration(
            ("Jwt:Issuer", "WorkDesk.Tests"),
            ("Jwt:Audience", "WorkDesk.Tests.Clients"),
            ("Jwt:SigningKey", ValidKey));

    [Fact]
    public void Load_binds_valid_settings_and_development_defaults()
    {
        var settings = JwtSettings.Load(ValidConfiguration(), Environment("Development"));

        settings.Issuer.Should().Be("WorkDesk.Tests");
        settings.Audience.Should().Be("WorkDesk.Tests.Clients");
        settings.SigningKey.Should().Be(ValidKey);
        settings.AccessTokenMinutes.Should().Be(15);
        settings.RefreshTokenDays.Should().Be(14);
        settings.RequireHttpsCookie.Should().BeFalse();
    }

    [Fact]
    public void Load_defaults_require_https_cookie_to_true_in_production()
    {
        var settings = JwtSettings.Load(ValidConfiguration(), Environment("Production"));

        settings.RequireHttpsCookie.Should().BeTrue();
    }

    [Fact]
    public void Load_allows_explicit_cookie_flag()
    {
        var configuration = Configuration(
            ("Jwt:Issuer", "WorkDesk.Tests"),
            ("Jwt:Audience", "WorkDesk.Tests.Clients"),
            ("Jwt:SigningKey", ValidKey),
            ("Jwt:RequireHttpsCookie", "false"),
            ("Jwt:AccessTokenMinutes", "30"),
            ("Jwt:RefreshTokenDays", "7"));

        var settings = JwtSettings.Load(configuration, Environment("Production"));

        settings.RequireHttpsCookie.Should().BeFalse();
        settings.AccessTokenMinutes.Should().Be(30);
        settings.RefreshTokenDays.Should().Be(7);
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Production")]
    public void Load_rejects_missing_or_short_signing_keys(string environment)
    {
        var missing = Configuration(
            ("Jwt:Issuer", "WorkDesk.Tests"),
            ("Jwt:Audience", "WorkDesk.Tests.Clients"));
        var shortKey = Configuration(
            ("Jwt:Issuer", "WorkDesk.Tests"),
            ("Jwt:Audience", "WorkDesk.Tests.Clients"),
            ("Jwt:SigningKey", "too-short"));

        var missingAct = () => JwtSettings.Load(missing, Environment(environment));
        var shortAct = () => JwtSettings.Load(shortKey, Environment(environment));

        missingAct.Should().Throw<InvalidOperationException>().WithMessage("Invalid Jwt:SigningKey.");
        shortAct.Should().Throw<InvalidOperationException>().WithMessage("Invalid Jwt:SigningKey.");
    }

    [Theory]
    [InlineData("true", true)]
    [InlineData("false", false)]
    [InlineData("True", true)]
    [InlineData("False", false)]
    public void Load_parses_boolean_cookie_flag_regardless_of_common_casing(
        string value,
        bool expected)
    {
        var configuration = Configuration(
            ("Jwt:Issuer", "WorkDesk.Tests"),
            ("Jwt:Audience", "WorkDesk.Tests.Clients"),
            ("Jwt:SigningKey", ValidKey),
            ("Jwt:RequireHttpsCookie", value));

        var settings = JwtSettings.Load(configuration, Environment("Development"));

        settings.RequireHttpsCookie.Should().Be(expected);
    }

    [Theory]
    [InlineData("yes")]
    [InlineData("1")]
    [InlineData("on")]
    [InlineData("")]
    [InlineData("TRUE")]
    public void Load_rejects_invalid_boolean_cookie_flag_values(string value)
    {
        var configuration = Configuration(
            ("Jwt:Issuer", "WorkDesk.Tests"),
            ("Jwt:Audience", "WorkDesk.Tests.Clients"),
            ("Jwt:SigningKey", ValidKey),
            ("Jwt:RequireHttpsCookie", value));

        var act = () => JwtSettings.Load(configuration, Environment("Development"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid Jwt:RequireHttpsCookie.");
    }

    [Fact]
    public void Load_rejects_invalid_issuer_audience_minutes_days_and_cookie_flag()
    {
        var invalidSettings = new IConfiguration[]
        {
            Configuration(("Jwt:Audience", "WorkDesk.Tests.Clients"), ("Jwt:SigningKey", ValidKey)),
            Configuration(("Jwt:Issuer", "WorkDesk.Tests"), ("Jwt:SigningKey", ValidKey)),
            Configuration(
                ("Jwt:Issuer", "WorkDesk.Tests"),
                ("Jwt:Audience", "WorkDesk.Tests.Clients"),
                ("Jwt:SigningKey", ValidKey),
                ("Jwt:AccessTokenMinutes", "0")),
            Configuration(
                ("Jwt:Issuer", "WorkDesk.Tests"),
                ("Jwt:Audience", "WorkDesk.Tests.Clients"),
                ("Jwt:SigningKey", ValidKey),
                ("Jwt:RefreshTokenDays", "999")),
            Configuration(
                ("Jwt:Issuer", "WorkDesk.Tests"),
                ("Jwt:Audience", "WorkDesk.Tests.Clients"),
                ("Jwt:SigningKey", ValidKey),
                ("Jwt:RequireHttpsCookie", "TRUE")),
        };

        foreach (var configuration in invalidSettings)
        {
            var act = () => JwtSettings.Load(configuration, Environment("Development"));
            act.Should().Throw<InvalidOperationException>();
        }
    }
}
