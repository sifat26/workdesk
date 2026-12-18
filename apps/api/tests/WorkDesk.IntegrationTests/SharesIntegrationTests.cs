using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using WorkDesk.Data;
using Xunit;

namespace WorkDesk.IntegrationTests;

public sealed class SharesIntegrationTests
{
    private const string Password = "correct horse battery staple";
    private const string CiphertextOne = "AQIDBAUGBwgJCgsMDQ4PEA";
    private const string CiphertextTwo = "AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA";
    private const string IvOne = "AAECAwQFBgcICQoL";
    private const string IvTwo = "CgsMDQ4PEBESExQVFhc";

    private static HttpClient CreateClient(WorkDeskApiFactory factory) =>
        factory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
        });

    private static void AttachBearer(HttpClient client, string accessToken)
    {
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync());

    private static async Task<string> RegisterAsync(HttpClient client, string email)
    {
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = Password,
            deviceName = "Synthetic Device",
        });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var json = await ReadJsonAsync(response);
        var token = json.RootElement.GetProperty("data").GetProperty("accessToken").GetString()!;
        AttachBearer(client, token);
        return token;
    }

    [Fact]
    public async Task Share_endpoints_require_authentication_except_public_fetch()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var client = CreateClient(factory);

        var create = await client.PostAsJsonAsync("/api/v1/shares", new
        {
            ciphertext = CiphertextOne,
            iv = IvOne,
            hasPasscode = false,
        });
        create.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var list = await client.GetAsync("/api/v1/shares");
        list.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var update = await client.PutAsJsonAsync("/api/v1/shares/abcdefghijkl", new { label = "Updated" });
        update.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var delete = await client.DeleteAsync("/api/v1/shares/abcdefghijkl");
        delete.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var publicFetch = await client.GetAsync("/api/v1/shares/abcdefghijkl");
        publicFetch.StatusCode.Should().Be(HttpStatusCode.NotFound);
        using var publicJson = await ReadJsonAsync(publicFetch);
        publicJson.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("not_found");
    }

    [Fact]
    public async Task Owner_can_create_list_update_delete_and_public_fetch_managed_share()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var owner = CreateClient(factory);
        using var other = CreateClient(factory);
        using var publicClient = CreateClient(factory);

        await RegisterAsync(owner, "share-owner@synthetic.example");
        var relogin = await owner.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = "share-owner@synthetic.example",
            password = Password,
            deviceName = "Synthetic Share Device",
        });
        relogin.StatusCode.Should().Be(HttpStatusCode.OK);
        using (var reloginJson = await ReadJsonAsync(relogin))
        {
            AttachBearer(owner, reloginJson.RootElement.GetProperty("data").GetProperty("accessToken").GetString()!);
        }
        await RegisterAsync(other, "share-other@synthetic.example");

        var create = await owner.PostAsJsonAsync("/api/v1/shares", new
        {
            ciphertext = CiphertextOne,
            iv = IvOne,
            hasPasscode = true,
            expiresInHours = 2,
            algorithm = "AES-256-GCM",
            label = "Synthetic share",
        });
        create.StatusCode.Should().Be(HttpStatusCode.OK);
        var createRaw = await create.Content.ReadAsStringAsync();
        createRaw.Should().NotContain(CiphertextOne);
        JsonDocument createJson;
        using (createJson = JsonDocument.Parse(createRaw))
        {
            createJson.RootElement.GetProperty("success").GetBoolean().Should().BeTrue();
            var data = createJson.RootElement.GetProperty("data");
            var slug = data.GetProperty("slug").GetString()!;
            slug.Should().MatchRegex("^[A-Za-z0-9_-]{12}$");
            data.GetProperty("hasPasscode").GetBoolean().Should().BeTrue();
            data.GetProperty("expiresAt").ValueKind.Should().Be(JsonValueKind.String);
            data.GetProperty("createdAt").ValueKind.Should().Be(JsonValueKind.String);
            data.GetProperty("updatedAt").ValueKind.Should().Be(JsonValueKind.String);
            data.TryGetProperty("ciphertext", out _).Should().BeFalse();
            data.TryGetProperty("iv", out _).Should().BeFalse();

            var list = await owner.GetAsync("/api/v1/shares");
            list.StatusCode.Should().Be(HttpStatusCode.OK);
            var listRaw = await list.Content.ReadAsStringAsync();
            listRaw.Should().NotContain(CiphertextOne).And.NotContain(IvOne);
            using var listJson = JsonDocument.Parse(listRaw);
            var items = listJson.RootElement.GetProperty("data");
            items.GetArrayLength().Should().Be(1);
            var listed = items[0];
            listed.GetProperty("slug").GetString().Should().Be(slug);
            listed.GetProperty("hasPasscode").GetBoolean().Should().BeTrue();
            listed.TryGetProperty("ciphertext", out _).Should().BeFalse();
            listed.TryGetProperty("iv", out _).Should().BeFalse();
            listed.TryGetProperty("email", out _).Should().BeFalse();

            var publicFetch = await publicClient.GetAsync($"/api/v1/shares/{slug}");
            publicFetch.StatusCode.Should().Be(HttpStatusCode.OK);
            var hasCacheControl = publicFetch.Headers.TryGetValues("Cache-Control", out var cacheHeaders);
            hasCacheControl.Should().BeTrue();
            cacheHeaders!.Should().Contain(value => value.Contains("no-store", StringComparison.OrdinalIgnoreCase));
            var hasPragma = publicFetch.Headers.TryGetValues("Pragma", out var pragmaHeaders);
            hasPragma.Should().BeTrue();
            pragmaHeaders!.Should().Contain(value => value.Contains("no-cache", StringComparison.OrdinalIgnoreCase));
            using var publicJson = await ReadJsonAsync(publicFetch);
            var publicData = publicJson.RootElement.GetProperty("data");
            publicData.GetProperty("slug").GetString().Should().Be(slug);
            publicData.GetProperty("ciphertext").GetString().Should().Be(CiphertextOne);
            publicData.GetProperty("iv").GetString().Should().Be(IvOne);
            publicData.GetProperty("algorithm").GetString().Should().Be("AES-256-GCM");
            publicData.GetProperty("hasPasscode").GetBoolean().Should().BeTrue();
            publicData.GetProperty("expiresAt").ValueKind.Should().Be(JsonValueKind.String);
            publicData.GetProperty("updatedAt").ValueKind.Should().Be(JsonValueKind.String);
            publicData.TryGetProperty("label", out _).Should().BeFalse();
            publicData.TryGetProperty("ownerUserId", out _).Should().BeFalse();

            var otherUpdate = await other.PutAsJsonAsync($"/api/v1/shares/{slug}", new
            {
                ciphertext = CiphertextTwo,
                iv = IvTwo,
            });
            otherUpdate.StatusCode.Should().Be(HttpStatusCode.Forbidden);
            using var otherUpdateJson = await ReadJsonAsync(otherUpdate);
            otherUpdateJson.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("forbidden");

            var otherDelete = await other.DeleteAsync($"/api/v1/shares/{slug}");
            otherDelete.StatusCode.Should().Be(HttpStatusCode.Forbidden);
            using var otherDeleteJson = await ReadJsonAsync(otherDelete);
            otherDeleteJson.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("forbidden");

            var otherList = await other.GetAsync("/api/v1/shares");
            otherList.StatusCode.Should().Be(HttpStatusCode.OK);
            using var otherListJson = await ReadJsonAsync(otherList);
            otherListJson.RootElement.GetProperty("data").GetArrayLength().Should().Be(0);

            var update = await owner.PutAsJsonAsync($"/api/v1/shares/{slug}", new
            {
                ciphertext = CiphertextTwo,
                iv = IvTwo,
                hasPasscode = false,
                expiresInHours = 4,
                label = "Updated label",
            });
            update.StatusCode.Should().Be(HttpStatusCode.OK);
            using var updateJson = await ReadJsonAsync(update);
            var updatedData = updateJson.RootElement.GetProperty("data");
            updatedData.GetProperty("slug").GetString().Should().Be(slug);
            updatedData.GetProperty("hasPasscode").GetBoolean().Should().BeFalse();
            updatedData.GetProperty("expiresAt").ValueKind.Should().Be(JsonValueKind.String);
            updatedData.TryGetProperty("ciphertext", out _).Should().BeFalse();

            var explicitExpiry = DateTimeOffset.UtcNow.AddHours(3);
            var updateExpiry = await owner.PutAsJsonAsync($"/api/v1/shares/{slug}", new
            {
                expiresAt = explicitExpiry,
            });
            updateExpiry.StatusCode.Should().Be(HttpStatusCode.OK);
            using var expiryJson = await ReadJsonAsync(updateExpiry);
            expiryJson.RootElement.GetProperty("data").GetProperty("expiresAt").GetDateTimeOffset()
                .Should().Be(explicitExpiry);

            var publicAfterUpdate = await publicClient.GetAsync($"/api/v1/shares/{slug}");
            publicAfterUpdate.StatusCode.Should().Be(HttpStatusCode.OK);
            using var publicAfterUpdateJson = await ReadJsonAsync(publicAfterUpdate);
            var publicAfterUpdateData = publicAfterUpdateJson.RootElement.GetProperty("data");
            publicAfterUpdateData.GetProperty("ciphertext").GetString().Should().Be(CiphertextTwo);
            publicAfterUpdateData.GetProperty("iv").GetString().Should().Be(IvTwo);
            publicAfterUpdateData.GetProperty("hasPasscode").GetBoolean().Should().BeFalse();

            var clearExpiry = await owner.PutAsJsonAsync($"/api/v1/shares/{slug}", new
            {
                clearExpiry = true,
            });
            clearExpiry.StatusCode.Should().Be(HttpStatusCode.OK);
            using var clearExpiryJson = await ReadJsonAsync(clearExpiry);
            clearExpiryJson.RootElement.GetProperty("data").GetProperty("expiresAt").ValueKind
                .Should().Be(JsonValueKind.Null);

            var delete = await owner.DeleteAsync($"/api/v1/shares/{slug}");
            delete.StatusCode.Should().Be(HttpStatusCode.OK);
            using var deleteJson = await ReadJsonAsync(delete);
            deleteJson.RootElement.GetProperty("success").GetBoolean().Should().BeTrue();
            deleteJson.RootElement.GetProperty("data").GetBoolean().Should().BeTrue();

            var publicAfterDelete = await publicClient.GetAsync($"/api/v1/shares/{slug}");
            publicAfterDelete.StatusCode.Should().Be(HttpStatusCode.NotFound);

            var updateAfterDelete = await owner.PutAsJsonAsync($"/api/v1/shares/{slug}", new { label = "Gone" });
            updateAfterDelete.StatusCode.Should().Be(HttpStatusCode.NotFound);

            var deleteAfterDelete = await owner.DeleteAsync($"/api/v1/shares/{slug}");
            deleteAfterDelete.StatusCode.Should().Be(HttpStatusCode.NotFound);

            var listAfterDelete = await owner.GetAsync("/api/v1/shares");
            using var listAfterDeleteJson = await ReadJsonAsync(listAfterDelete);
            listAfterDeleteJson.RootElement.GetProperty("data").GetArrayLength().Should().Be(0);
        }
    }

    [Fact]
    public async Task Public_fetch_returns_not_found_for_expired_share()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var owner = CreateClient(factory);
        using var publicClient = CreateClient(factory);
        await RegisterAsync(owner, "expiry-owner@synthetic.example");

        var create = await owner.PostAsJsonAsync("/api/v1/shares", new
        {
            ciphertext = CiphertextOne,
            iv = IvOne,
            hasPasscode = false,
            expiresInHours = 1,
        });
        create.StatusCode.Should().Be(HttpStatusCode.OK);
        using var createJson = await ReadJsonAsync(create);
        var slug = createJson.RootElement.GetProperty("data").GetProperty("slug").GetString()!;

        using (var scope = factory.Services.CreateScope())
        {
            var database = scope.ServiceProvider.GetRequiredService<WorkDeskDbContext>();
            var share = await database.SharedDocuments.SingleAsync(candidate => candidate.Slug == slug);
            share.ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1);
            await database.SaveChangesAsync();
        }

        var expired = await publicClient.GetAsync($"/api/v1/shares/{slug}");
        expired.StatusCode.Should().Be(HttpStatusCode.NotFound);
        using var expiredJson = await ReadJsonAsync(expired);
        expiredJson.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("not_found");

        var otherMissing = await owner.PutAsJsonAsync("/api/v1/shares/missingSlug1", new { label = "Updated" });
        otherMissing.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
