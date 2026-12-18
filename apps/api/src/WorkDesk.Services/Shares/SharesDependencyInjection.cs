using Microsoft.Extensions.DependencyInjection;

namespace WorkDesk.Services.Shares;

public static class SharesDependencyInjection
{
    public static IServiceCollection AddWorkDeskShares(this IServiceCollection services)
    {
        services.AddScoped<SharesService>();
        return services;
    }
}
