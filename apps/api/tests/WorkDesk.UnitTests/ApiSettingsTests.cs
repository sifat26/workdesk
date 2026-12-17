using FluentAssertions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Npgsql;
using NSubstitute;
using WorkDesk.Api.Configuration;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class ApiSettingsTests
{
    private const string ValidConnection =
        "Host=127.0.0.1;Port=5432;Database=workdesk_test;Username=workdesk;Password=not-a-real-secret";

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

    private static IConfiguration ValidConfiguration(
        string environment = "Development",
        string? host = null,
        string? port = null,
        string? docsEnabled = null,
        string? connectionString = null,
        string? allowContainerNetworking = null)
    {
        var values = new List<(string Key, string? Value)>
        {
            ("WorkDesk:Host", host ?? "127.0.0.1"),
            ("WorkDesk:Port", port ?? "3001"),
            ("WorkDesk:DocsEnabled", docsEnabled ?? "false"),
            ("ConnectionStrings:WorkDesk", connectionString ?? ValidConnection),
        };
        if (allowContainerNetworking is not null)
            values.Add(("WorkDesk:AllowContainerNetworking", allowContainerNetworking));
        return Configuration(values.ToArray());
    }

    [Fact]
    public void Load_accepts_valid_development_configuration()
    {
        var settings = ApiSettings.Load(
            ValidConfiguration(host: "127.0.0.1", port: "3100", docsEnabled: "true"),
            Environment("Development"));

        settings.Host.Should().Be("127.0.0.1");
        settings.Port.Should().Be(3100);
        settings.DocsEnabled.Should().BeTrue();
        var connection = new NpgsqlConnectionStringBuilder(settings.ConnectionString);
        connection.Host.Should().Be("127.0.0.1");
        connection.Port.Should().Be(5432);
        connection.Database.Should().Be("workdesk_test");
        connection.Username.Should().Be("workdesk");
        connection.Timeout.Should().Be(2);
        connection.CommandTimeout.Should().Be(2);
        connection.MaxPoolSize.Should().Be(5);
        connection.ConnectionIdleLifetime.Should().Be(10);
        connection.ConnectionPruningInterval.Should().Be(10);
    }

    [Fact]
    public void Load_applies_loopback_defaults_when_optional_values_are_absent()
    {
        var settings = ApiSettings.Load(
            Configuration(("ConnectionStrings:WorkDesk", ValidConnection)),
            Environment("Production"));

        settings.Host.Should().Be("127.0.0.1");
        settings.Port.Should().Be(3001);
        settings.DocsEnabled.Should().BeFalse();
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    [InlineData("Production")]
    public void Load_accepts_known_environments_with_docs_disabled(string environment)
    {
        var settings = ApiSettings.Load(ValidConfiguration(), Environment(environment));

        settings.DocsEnabled.Should().BeFalse();
    }

    [Fact]
    public void Load_rejects_docs_enabled_outside_development()
    {
        var act = () => ApiSettings.Load(
            ValidConfiguration(docsEnabled: "true"),
            Environment("Production"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid WorkDesk:DocsEnabled.");
    }

    [Fact]
    public void Load_rejects_unknown_environment_names()
    {
        var act = () => ApiSettings.Load(ValidConfiguration(), Environment("Staging"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid ASPNETCORE_ENVIRONMENT.");
    }

    [Theory]
    [InlineData("0.0.0.0")]
    [InlineData("192.168.1.10")]
    [InlineData("localhost")]
    [InlineData("::")]
    public void Load_rejects_non_loopback_hosts(string host)
    {
        var act = () => ApiSettings.Load(ValidConfiguration(host: host), Environment("Development"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid WorkDesk:Host.");
    }

    [Theory]
    [InlineData("0.0.0.0", "Host=postgres;Port=5432;Database=workdesk;Username=workdesk;Password=secret")]
    [InlineData("127.0.0.1", "Host=postgres;Port=5432;Database=workdesk;Username=workdesk;Password=secret")]
    public void Load_production_rejects_non_loopback_networking_without_opt_in(string host, string connectionString)
    {
        var act = () => ApiSettings.Load(
            ValidConfiguration(host: host, connectionString: connectionString),
            Environment("Production"));

        act.Should().Throw<InvalidOperationException>();
    }

    [Fact]
    public void Load_production_accepts_container_networking_with_explicit_opt_in()
    {
        var settings = ApiSettings.Load(
            ValidConfiguration(
                host: "0.0.0.0",
                port: "8080",
                connectionString: "Host=postgres;Port=5432;Database=workdesk;Username=workdesk;Password=secret",
                allowContainerNetworking: "true"),
            Environment("Production"));

        settings.Host.Should().Be("0.0.0.0");
        settings.Port.Should().Be(8080);
        settings.AllowContainerNetworking.Should().BeTrue();
        new NpgsqlConnectionStringBuilder(settings.ConnectionString).Host.Should().Be("postgres");
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public void Load_rejects_container_networking_opt_in_outside_production(string environment)
    {
        var act = () => ApiSettings.Load(
            ValidConfiguration(allowContainerNetworking: "true"),
            Environment(environment));

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("Invalid WorkDesk:AllowContainerNetworking.");
    }

    [Fact]
    public void Load_rejects_invalid_container_networking_flag()
    {
        var act = () => ApiSettings.Load(
            ValidConfiguration(allowContainerNetworking: "maybe"),
            Environment("Production"));

        act.Should().Throw<InvalidOperationException>()
            .WithMessage("Invalid WorkDesk:AllowContainerNetworking.");
    }

    [Theory]
    [InlineData("0")]
    [InlineData("65536")]
    [InlineData("-1")]
    [InlineData("abc")]
    [InlineData("3001 ")]
    public void Load_rejects_invalid_ports(string port)
    {
        var act = () => ApiSettings.Load(ValidConfiguration(port: port), Environment("Development"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid WorkDesk:Port.");
    }

    [Theory]
    [InlineData("TRUE")]
    [InlineData("FALSE")]
    [InlineData("1")]
    [InlineData("")]
    public void Load_rejects_non_literal_docs_flag_values(string docsEnabled)
    {
        var act = () => ApiSettings.Load(
            ValidConfiguration(docsEnabled: docsEnabled),
            Environment("Development"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid WorkDesk:DocsEnabled.");
    }

    [Theory]
    [InlineData("")]
    [InlineData("Host=10.0.0.1;Port=5432;Database=workdesk;Username=workdesk;Password=secret")]
    [InlineData("Host=db.example.com;Port=5432;Database=workdesk;Username=workdesk;Password=secret")]
    [InlineData("Host=127.0.0.1;Port=5432;Database=workdesk;Username=workdesk")]
    [InlineData("Host=127.0.0.1;Port=70000;Database=workdesk;Username=workdesk;Password=secret")]
    public void Load_rejects_invalid_database_connection_strings(string connectionString)
    {
        var act = () => ApiSettings.Load(
            ValidConfiguration(connectionString: connectionString),
            Environment("Development"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid ConnectionStrings:WorkDesk.");
    }

    [Fact]
    public void Load_rejects_missing_database_connection_string()
    {
        var configuration = Configuration(
            ("WorkDesk:Host", "127.0.0.1"),
            ("WorkDesk:Port", "3001"),
            ("WorkDesk:DocsEnabled", "false"));

        var act = () => ApiSettings.Load(configuration, Environment("Development"));

        act.Should().Throw<InvalidOperationException>().WithMessage("Invalid ConnectionStrings:WorkDesk.");
    }
}
