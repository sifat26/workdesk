using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Xunit;

namespace WorkDesk.IntegrationTests;

public sealed class HealthEndpointTests
{
    [Fact]
    public async Task Live_returns_exact_ok_json_without_database_contact()
    {
        using var factory = new WorkDeskApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/v1/health/live");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        response.Content.Headers.ContentType!.MediaType.Should().Be("application/json");
        (await response.Content.ReadAsStringAsync()).Should().Be("{\"status\":\"ok\"}");
    }

    [Fact]
    public async Task Ready_returns_503_not_ready_when_database_is_unreachable()
    {
        using var factory = new WorkDeskApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/v1/health/ready");

        response.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        response.Content.Headers.ContentType!.MediaType.Should().Be("application/json");
        (await response.Content.ReadAsStringAsync()).Should().Be("{\"status\":\"not_ready\"}");
    }

    [Fact]
    public async Task Unknown_product_routes_remain_absent()
    {
        using var factory = new WorkDeskApiFactory();
        using var client = factory.CreateClient();

        using var response = await client.GetAsync("/api/v1/identity/users");

        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
