using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace WorkDesk.IntegrationTests;

public sealed class WorkDeskApiFactory : WebApplicationFactory<Program>
{
    public const string UnreachableConnectionString =
        "Host=127.0.0.1;Port=59999;Database=workdesk_test;Username=workdesk;Password=not-a-real-secret";

    private readonly string _environment;
    private readonly bool _docsEnabled;

    public WorkDeskApiFactory(string environment = "Development", bool docsEnabled = true)
    {
        _environment = environment;
        _docsEnabled = docsEnabled;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(_environment);
        builder.UseSetting("WorkDesk:Host", "127.0.0.1");
        builder.UseSetting("WorkDesk:Port", "3001");
        builder.UseSetting("WorkDesk:DocsEnabled", _docsEnabled ? "true" : "false");
        builder.UseSetting("ConnectionStrings:WorkDesk", UnreachableConnectionString);
    }
}
