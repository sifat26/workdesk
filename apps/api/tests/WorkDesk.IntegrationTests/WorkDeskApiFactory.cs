using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using WorkDesk.Data;

namespace WorkDesk.IntegrationTests;

public sealed class WorkDeskApiFactory : WebApplicationFactory<Program>
{
    public const string UnreachableConnectionString =
        "Host=127.0.0.1;Port=59999;Database=workdesk_test;Username=workdesk;Password=not-a-real-secret";

    public const string TestSigningKey = "integration-test-signing-key-with-at-least-32-bytes";

    private readonly string _environment;
    private readonly bool _docsEnabled;
    private readonly bool _useInMemory;
    private readonly string _databaseName;
    private readonly IReadOnlyDictionary<string, string?>? _settings;
    private readonly Action<IServiceCollection>? _configureServices;

    public WorkDeskApiFactory(
        string environment = "Development",
        bool docsEnabled = true,
        bool useInMemory = false,
        string? databaseName = null,
        IReadOnlyDictionary<string, string?>? settings = null,
        Action<IServiceCollection>? configureServices = null)
    {
        _environment = environment;
        _docsEnabled = docsEnabled;
        _useInMemory = useInMemory;
        _databaseName = databaseName ?? $"workdesk-integration-{Guid.NewGuid():N}";
        _settings = settings;
        _configureServices = configureServices;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(_environment);
        builder.UseSetting("WorkDesk:Host", "127.0.0.1");
        builder.UseSetting("WorkDesk:Port", "3001");
        builder.UseSetting("WorkDesk:DocsEnabled", _docsEnabled ? "true" : "false");
        builder.UseSetting("ConnectionStrings:WorkDesk", UnreachableConnectionString);
        builder.UseSetting("Jwt:Issuer", "WorkDesk.IntegrationTests");
        builder.UseSetting("Jwt:Audience", "WorkDesk.IntegrationTests.Clients");
        builder.UseSetting("Jwt:SigningKey", TestSigningKey);
        builder.UseSetting("Jwt:AccessTokenMinutes", "15");
        builder.UseSetting("Jwt:RefreshTokenDays", "14");
        builder.UseSetting("Jwt:RequireHttpsCookie", "false");
        if (_settings is not null)
        {
            foreach (var setting in _settings)
                builder.UseSetting(setting.Key, setting.Value);
        }
        if (_useInMemory)
        {
            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<WorkDeskDbContext>>();
                services.RemoveAll<IDbContextOptionsConfiguration<WorkDeskDbContext>>();
                services.RemoveAll<WorkDeskDbContext>();
                var npgsqlDescriptors = services
                    .Where(descriptor =>
                        (descriptor.ServiceType.FullName?.Contains("Npgsql", StringComparison.Ordinal) ?? false)
                        || (descriptor.ServiceType.FullName?.Contains("IDatabaseProvider", StringComparison.Ordinal) ?? false)
                        || (descriptor.ImplementationType?.FullName?.Contains("Npgsql", StringComparison.Ordinal) ?? false)
                        || (descriptor.ImplementationInstance?.GetType().FullName?.Contains("Npgsql", StringComparison.Ordinal) ?? false))
                    .ToList();
                foreach (var descriptor in npgsqlDescriptors)
                    services.Remove(descriptor);
                services.AddDbContext<WorkDeskDbContext>(
                    options => options.UseInMemoryDatabase(_databaseName),
                    ServiceLifetime.Scoped,
                    ServiceLifetime.Scoped);
            });
        }
        if (_configureServices is not null)
            builder.ConfigureServices(_configureServices);
    }
}
