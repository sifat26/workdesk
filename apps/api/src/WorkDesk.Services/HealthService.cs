using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Interfaces;
using WorkDesk.Services.Auth;
using WorkDesk.Services.Devices;
using WorkDesk.Services.Sync;
using WorkDesk.Services.Vault;

namespace WorkDesk.Services;

public sealed class HealthService(IDatabaseReadiness database)
{
    public async Task<bool> IsReadyAsync(CancellationToken cancellationToken)
    {
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(TimeSpan.FromMilliseconds(2800));
        try
        {
            return await database.IsReadyAsync(deadline.Token);
        }
        catch (Exception) when (!cancellationToken.IsCancellationRequested)
        {
            return false;
        }
    }
}

public static class DependencyInjection
{
    public static IServiceCollection AddWorkDeskServices(this IServiceCollection services, JwtSettings jwtSettings)
    {
        services.AddSingleton(jwtSettings);
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        services.AddScoped<HealthService>();
        services.AddScoped<AuthService>();
        services.AddScoped<DeviceService>();
        services.AddScoped<VaultBootstrapService>();
        services.AddScoped<SyncService>();
        return services;
    }
}
