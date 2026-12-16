using System.Net;
using Microsoft.OpenApi;
using WorkDesk.Api;
using WorkDesk.Api.Configuration;
using WorkDesk.Data;
using WorkDesk.Services;

try
{
    var builder = WebApplication.CreateBuilder(args);
    var settings = ApiSettings.Load(builder.Configuration, builder.Environment);
    builder.WebHost.ConfigureKestrel(options => options.Listen(IPAddress.Parse(settings.Host), settings.Port));
    builder.Logging.AddFilter("Microsoft.EntityFrameworkCore", LogLevel.None);
    builder.Logging.AddFilter("Npgsql", LogLevel.None);
    builder.Services.AddWorkDeskData(settings.ConnectionString);
    builder.Services.AddWorkDeskServices();
    builder.Services.AddControllers();
    builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
    builder.Services.AddProblemDetails();
    if (settings.DocsEnabled)
    {
        builder.Services.AddOpenApi("v1", options =>
        {
            options.OpenApiVersion = OpenApiSpecVersion.OpenApi3_0;
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Info.Title = "WorkDesk API";
                document.Info.Version = "v1";
                return Task.CompletedTask;
            });
        });
    }

    var app = builder.Build();
    app.UseExceptionHandler();
    app.MapControllers();
    if (settings.DocsEnabled)
    {
        app.MapOpenApi("/api/v1/openapi.json");
        app.UseSwaggerUI(options =>
        {
            options.RoutePrefix = "api/v1/docs";
            options.SwaggerEndpoint("/api/v1/openapi.json", "WorkDesk API v1");
        });
    }

    await app.RunAsync();
    return 0;
}
catch (InvalidOperationException exception)
{
    Console.Error.WriteLine(exception.Message);
    return 1;
}

public partial class Program { }
