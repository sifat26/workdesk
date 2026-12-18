using System.Net;
using System.Text.Json;
using FluentAssertions;
using Xunit;

namespace WorkDesk.IntegrationTests;

public sealed class OpenApiExposureTests
{
    private static readonly string[] ExpectedPaths =
    [
        "/api/v1/health/live",
        "/api/v1/health/ready",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/auth/me",
        "/api/v1/devices",
        "/api/v1/devices/enroll",
        "/api/v1/devices/{id}",
        "/api/v1/vault/bootstrap",
        "/api/v1/sync/changes",
        "/api/v1/sync/push",
        "/api/v1/mail/status",
        "/api/v1/mail/send",
        "/api/v1/shares",
        "/api/v1/shares/{slug}",
    ];

    [Fact]
    public async Task OpenApi_json_and_ui_are_available_in_development_when_enabled()
    {
        using var factory = new WorkDeskApiFactory("Development", docsEnabled: true);
        using var client = factory.CreateClient();

        using var documentResponse = await client.GetAsync("/api/v1/openapi.json");
        documentResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        documentResponse.Content.Headers.ContentType!.MediaType.Should().Be("application/json");

        using var document = JsonDocument.Parse(await documentResponse.Content.ReadAsStringAsync());
        var root = document.RootElement;
        root.GetProperty("openapi").GetString().Should().StartWith("3.0.");
        var paths = root.GetProperty("paths").EnumerateObject().Select(path => path.Name).ToArray();
        paths.Should().Contain(ExpectedPaths);
        paths.Should().HaveCount(ExpectedPaths.Length);

        using var uiResponse = await client.GetAsync("/api/v1/docs/index.html");
        uiResponse.StatusCode.Should().Be(HttpStatusCode.OK);
        uiResponse.Content.Headers.ContentType!.MediaType.Should().Be("text/html");
    }

    [Fact]
    public async Task Documentation_routes_are_absent_when_disabled_or_outside_development()
    {
        using var developmentFactory = new WorkDeskApiFactory("Development", docsEnabled: false);
        using var developmentClient = developmentFactory.CreateClient();
        using var productionFactory = new WorkDeskApiFactory("Production", docsEnabled: false);
        using var productionClient = productionFactory.CreateClient();

        foreach (var client in new[] { developmentClient, productionClient })
        {
            using var openApi = await client.GetAsync("/api/v1/openapi.json");
            openApi.StatusCode.Should().Be(HttpStatusCode.NotFound);

            using var docs = await client.GetAsync("/api/v1/docs/index.html");
            docs.StatusCode.Should().Be(HttpStatusCode.NotFound);

            using var live = await client.GetAsync("/api/v1/health/live");
            live.StatusCode.Should().Be(HttpStatusCode.OK);
        }
    }
}
