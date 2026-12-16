using Microsoft.Extensions.DependencyInjection;
using WorkDesk.Core.Interfaces;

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
    public static IServiceCollection AddWorkDeskServices(this IServiceCollection services)
        => services.AddScoped<HealthService>();
}
