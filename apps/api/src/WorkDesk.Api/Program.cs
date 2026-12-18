using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using WorkDesk.Api;
using WorkDesk.Api.Configuration;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Data;
using WorkDesk.Services;
using WorkDesk.Services.Auth;
using WorkDesk.Services.Mail;
using WorkDesk.Services.Shares;

try
{
    var builder = WebApplication.CreateBuilder(args);
    var settings = ApiSettings.Load(builder.Configuration, builder.Environment);
    var jwtSettings = JwtSettings.Load(builder.Configuration, builder.Environment);
    builder.WebHost.ConfigureKestrel(options => options.Listen(IPAddress.Parse(settings.Host), settings.Port));
    builder.Logging.AddFilter("Microsoft.EntityFrameworkCore", LogLevel.Warning);
    builder.Logging.AddFilter("Npgsql", LogLevel.Warning);
    builder.Services.AddWorkDeskData(settings.ConnectionString);
    builder.Services.AddWorkDeskServices(jwtSettings);
    builder.Services.AddWorkDeskMail(builder.Configuration);
    builder.Services.AddWorkDeskShares();
    builder.Services.AddSingleton<IAccessTokenService, JwtAccessTokenService>();
    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.MapInboundClaims = false;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = jwtSettings.Issuer,
                ValidateAudience = true,
                ValidAudience = jwtSettings.Audience,
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings.SigningKey)),
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromSeconds(30),
                NameClaimType = JwtRegisteredClaimNames.Sub,
            };
            options.Events = new JwtBearerEvents
            {
                OnChallenge = async context =>
                {
                    context.HandleResponse();
                    if (context.Response.HasStarted) return;
                    context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                    context.Response.ContentType = "application/json";
                    await context.Response.WriteAsJsonAsync(ApiResponse<object>.Fail("unauthorized"));
                },
                OnForbidden = async context =>
                {
                    if (context.Response.HasStarted) return;
                    context.Response.StatusCode = StatusCodes.Status403Forbidden;
                    context.Response.ContentType = "application/json";
                    await context.Response.WriteAsJsonAsync(ApiResponse<object>.Fail("forbidden"));
                },
            };
        });
    builder.Services.AddAuthorization();
    builder.Services.AddControllers();
    builder.Services.Configure<ApiBehaviorOptions>(options =>
    {
        options.InvalidModelStateResponseFactory = _ =>
            new BadRequestObjectResult(ApiResponse<object>.Fail("invalid_request"));
    });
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
    app.UseAuthentication();
    app.UseAuthorization();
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
