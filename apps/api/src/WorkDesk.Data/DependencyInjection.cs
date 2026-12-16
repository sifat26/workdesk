using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using WorkDesk.Core.Interfaces;
using WorkDesk.Data.Repositories;

namespace WorkDesk.Data;

public static class DependencyInjection
{
    public static IServiceCollection AddWorkDeskData(this IServiceCollection services, string connectionString)
    {
        services.AddDbContext<WorkDeskDbContext>(options => options.UseNpgsql(connectionString));
        services.AddScoped<IDatabaseReadiness, DatabaseReadiness>();
        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<IDeviceRepository, DeviceRepository>();
        return services;
    }
}
