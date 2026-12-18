using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace WorkDesk.Services.Mail;

public static class MailDependencyInjection
{
    public static IServiceCollection AddWorkDeskMail(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton(MailSettings.Load(configuration));
        services.TryAddSingleton(TimeProvider.System);
        services.AddSingleton<IDnsResolver, HostAddressResolver>();
        services.AddSingleton<ISmtpTransport, MailKitSmtpTransport>();
        services.AddSingleton<MailRateLimiter>();
        services.AddScoped<IMailSenderService, MailService>();
        return services;
    }
}
