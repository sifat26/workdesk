using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Xunit;

namespace WorkDesk.IntegrationTests;

public sealed class AuthSyncIntegrationTests
{
    private static JsonSerializerOptions JsonOptions { get; } = new(JsonSerializerDefaults.Web);

    private static HttpClient CreateClient(WorkDeskApiFactory factory) =>
        factory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
        });

    private static void AttachBearer(HttpClient client, string accessToken)
    {
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
    }

    private static string ExtractRefreshCookie(HttpResponseMessage response)
    {
        var setCookie = response.Headers.TryGetValues("Set-Cookie", out var values)
            ? values.Single(value => value.StartsWith("workdesk_refresh_token=", StringComparison.Ordinal))
            : throw new InvalidOperationException("Refresh cookie was not set.");
        return setCookie;
    }

    private static string RefreshCookieHeader(string setCookie) => setCookie.Split(';', 2)[0];

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync());

    private static HttpRequestMessage RequestWithCookie(HttpMethod method, string url, string? cookie = null)
    {
        var request = new HttpRequestMessage(method, url);
        if (cookie is not null) request.Headers.Add("Cookie", cookie);
        return request;
    }

    [Fact]
    public async Task Auth_lifecycle_register_me_logout_login_rotation_and_reuse_detection()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var client = CreateClient(factory);

        var register = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email = "Owner@Example.com",
            password = "correct horse battery staple",
            deviceName = "Laptop",
        });

        register.StatusCode.Should().Be(HttpStatusCode.OK);
        var registerSetCookie = ExtractRefreshCookie(register);
        var registerCookie = RefreshCookieHeader(registerSetCookie);
        registerSetCookie.Should().Contain("httponly").And.Contain("samesite=lax").And.NotContain("secure");
        using var registerJson = await ReadJsonAsync(register);
        registerJson.RootElement.GetProperty("success").GetBoolean().Should().BeTrue();
        var registerData = registerJson.RootElement.GetProperty("data");
        var accessToken = registerData.GetProperty("accessToken").GetString()!;
        var userId = registerData.GetProperty("userId").GetGuid();
        var deviceId = registerData.GetProperty("deviceId").GetGuid();
        registerData.GetProperty("email").GetString().Should().Be("owner@example.com");

        var duplicate = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email = "owner@example.com",
            password = "another-password",
            deviceName = "Phone",
        });
        duplicate.StatusCode.Should().Be(HttpStatusCode.Conflict);

        AttachBearer(client, accessToken);
        var me = await client.GetAsync("/api/v1/auth/me");
        me.StatusCode.Should().Be(HttpStatusCode.OK);
        using var meJson = await ReadJsonAsync(me);
        var meData = meJson.RootElement.GetProperty("data");
        meData.GetProperty("userId").GetGuid().Should().Be(userId);
        meData.GetProperty("deviceId").GetGuid().Should().Be(deviceId);
        meData.GetProperty("hasVaultBootstrap").GetBoolean().Should().BeFalse();

        using var logoutRequest = RequestWithCookie(HttpMethod.Post, "/api/v1/auth/logout", registerCookie);
        var logout = await client.SendAsync(logoutRequest);
        logout.StatusCode.Should().Be(HttpStatusCode.OK);
        var logoutCookie = ExtractRefreshCookie(logout);
        logoutCookie.Should().Contain("workdesk_refresh_token=;").And.Contain("expires=Thu, 01 Jan 1970");

        using var refreshAfterLogoutRequest = RequestWithCookie(HttpMethod.Post, "/api/v1/auth/refresh", registerCookie);
        var refreshAfterLogout = await client.SendAsync(refreshAfterLogoutRequest);
        refreshAfterLogout.StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var login = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = "OWNER@example.com",
            password = "correct horse battery staple",
            deviceId,
            deviceName = "Laptop Updated",
        });
        login.StatusCode.Should().Be(HttpStatusCode.OK);
        var loginSetCookie = ExtractRefreshCookie(login);
        var loginCookie = RefreshCookieHeader(loginSetCookie);
        using var loginJson = await ReadJsonAsync(login);
        loginJson.RootElement.GetProperty("data").GetProperty("deviceId").GetGuid().Should().Be(deviceId);
        loginJson.RootElement.GetProperty("data").GetProperty("deviceName").GetString().Should().Be("Laptop Updated");

        using var refreshOneRequest = RequestWithCookie(HttpMethod.Post, "/api/v1/auth/refresh", loginCookie);
        var refreshOne = await client.SendAsync(refreshOneRequest);
        refreshOne.StatusCode.Should().Be(HttpStatusCode.OK);
        var refreshOneSetCookie = ExtractRefreshCookie(refreshOne);
        var refreshOneCookie = RefreshCookieHeader(refreshOneSetCookie);
        refreshOneCookie.Should().NotBe(loginCookie);

        using var refreshTwoRequest = RequestWithCookie(HttpMethod.Post, "/api/v1/auth/refresh", refreshOneCookie);
        var refreshTwo = await client.SendAsync(refreshTwoRequest);
        refreshTwo.StatusCode.Should().Be(HttpStatusCode.OK);
        var refreshTwoSetCookie = ExtractRefreshCookie(refreshTwo);
        var refreshTwoCookie = RefreshCookieHeader(refreshTwoSetCookie);
        refreshTwoCookie.Should().NotBe(refreshOneCookie);

        using var reuseRequest = RequestWithCookie(HttpMethod.Post, "/api/v1/auth/refresh", refreshOneCookie);
        var reuse = await client.SendAsync(reuseRequest);
        reuse.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var reuseJson = await ReadJsonAsync(reuse);
        reuseJson.RootElement.GetProperty("success").GetBoolean().Should().BeFalse();
        reuseJson.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("unauthorized");

        using var refreshAfterReuseRequest = RequestWithCookie(HttpMethod.Post, "/api/v1/auth/refresh", refreshTwoCookie);
        var refreshAfterReuse = await client.SendAsync(refreshAfterReuseRequest);
        refreshAfterReuse.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Devices_vault_bootstrap_and_sync_end_to_end()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var client = CreateClient(factory);

        var register = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email = "sync@example.com",
            password = "correct horse battery staple",
            deviceName = "Primary",
        });
        using var registerJson = await ReadJsonAsync(register);
        var accessToken = registerJson.RootElement.GetProperty("data").GetProperty("accessToken").GetString()!;
        AttachBearer(client, accessToken);

        var devices = await client.GetAsync("/api/v1/devices");
        devices.StatusCode.Should().Be(HttpStatusCode.OK);
        using var devicesJson = await ReadJsonAsync(devices);
        devicesJson.RootElement.GetProperty("data").GetArrayLength().Should().Be(1);

        var enroll = await client.PostAsJsonAsync("/api/v1/devices/enroll", new { name = "Second" });
        enroll.StatusCode.Should().Be(HttpStatusCode.Created);
        using var enrollJson = await ReadJsonAsync(enroll);
        var secondDeviceId = enrollJson.RootElement.GetProperty("data").GetProperty("id").GetGuid();

        var revoke = await client.DeleteAsync($"/api/v1/devices/{secondDeviceId}");
        revoke.StatusCode.Should().Be(HttpStatusCode.OK);
        var missingDevice = await client.DeleteAsync($"/api/v1/devices/{Guid.NewGuid()}");
        missingDevice.StatusCode.Should().Be(HttpStatusCode.NotFound);

        var devicesAfter = await client.GetAsync("/api/v1/devices");
        using var devicesAfterJson = await ReadJsonAsync(devicesAfter);
        var revoked = devicesAfterJson.RootElement.GetProperty("data")
            .EnumerateArray()
            .Single(device => device.GetProperty("id").GetGuid() == secondDeviceId);
        revoked.GetProperty("revokedAt").ValueKind.Should().Be(JsonValueKind.String);

        var bootstrapBefore = await client.GetAsync("/api/v1/vault/bootstrap");
        using var bootstrapBeforeJson = await ReadJsonAsync(bootstrapBefore);
        bootstrapBeforeJson.RootElement.GetProperty("data").GetProperty("configured").GetBoolean().Should().BeFalse();

        var putBootstrap = await client.PutAsJsonAsync("/api/v1/vault/bootstrap", new
        {
            vaultKdfSalt = "c2FsdC1vcGFxdWUtMTYtYnl0ZXM",
            vaultKdfParamsJson = "{\"algorithm\":\"argon2id13\",\"opslimit\":2}",
            encryptedVaultKeyJson = "{\"v\":1,\"suite\":\"xchacha20-poly1305-ietf\",\"ciphertext\":\"opaque\"}",
        });
        putBootstrap.StatusCode.Should().Be(HttpStatusCode.OK);

        var bootstrapAfter = await client.GetAsync("/api/v1/vault/bootstrap");
        using var bootstrapAfterJson = await ReadJsonAsync(bootstrapAfter);
        var bootstrapData = bootstrapAfterJson.RootElement.GetProperty("data");
        bootstrapData.GetProperty("configured").GetBoolean().Should().BeTrue();
        bootstrapData.GetProperty("vaultKdfSalt").GetString().Should().Be("c2FsdC1vcGFxdWUtMTYtYnl0ZXM");
        bootstrapData.GetProperty("vaultKdfParamsJson").GetString().Should().Contain("argon2id13");

        var me = await client.GetAsync("/api/v1/auth/me");
        using var meJson = await ReadJsonAsync(me);
        meJson.RootElement.GetProperty("data").GetProperty("hasVaultBootstrap").GetBoolean().Should().BeTrue();

        var itemId = Guid.NewGuid();
        var createPush = await client.PostAsJsonAsync("/api/v1/sync/push", new
        {
            mutations = new[]
            {
                new
                {
                    id = itemId,
                    itemType = "note",
                    expectedRevision = 0,
                    envelopeJson = "{\"v\":1,\"ciphertext\":\"one\"}",
                    deleted = false,
                },
            },
        });
        createPush.StatusCode.Should().Be(HttpStatusCode.OK);
        using var createPushJson = await ReadJsonAsync(createPush);
        var created = createPushJson.RootElement.GetProperty("data").GetProperty("applied")[0];
        created.GetProperty("revision").GetInt64().Should().Be(1);
        created.GetProperty("syncSeq").GetInt64().Should().Be(1);
        createPushJson.RootElement.GetProperty("data").GetProperty("serverCursor").GetInt64().Should().Be(1);

        var conflictPush = await client.PostAsJsonAsync("/api/v1/sync/push", new
        {
            mutations = new[]
            {
                new
                {
                    id = itemId,
                    itemType = "note",
                    expectedRevision = 99,
                    envelopeJson = "{\"v\":1,\"ciphertext\":\"stale\"}",
                    deleted = false,
                },
            },
        });
        conflictPush.StatusCode.Should().Be(HttpStatusCode.OK);
        using var conflictPushJson = await ReadJsonAsync(conflictPush);
        var conflict = conflictPushJson.RootElement.GetProperty("data").GetProperty("conflicts")[0];
        conflict.GetProperty("revision").GetInt64().Should().Be(1);
        conflict.GetProperty("envelopeJson").GetString().Should().Contain("one");
        conflictPushJson.RootElement.GetProperty("data").GetProperty("applied").GetArrayLength().Should().Be(0);

        var updatePush = await client.PostAsJsonAsync("/api/v1/sync/push", new
        {
            mutations = new[]
            {
                new
                {
                    id = itemId,
                    itemType = "note",
                    expectedRevision = 1,
                    envelopeJson = "{\"v\":1,\"ciphertext\":\"two\"}",
                    deleted = false,
                },
            },
        });
        updatePush.StatusCode.Should().Be(HttpStatusCode.OK);
        using var updatePushJson = await ReadJsonAsync(updatePush);
        updatePushJson.RootElement.GetProperty("data").GetProperty("applied")[0].GetProperty("revision").GetInt64().Should().Be(2);

        var deletePush = await client.PostAsJsonAsync("/api/v1/sync/push", new
        {
            mutations = new[]
            {
                new
                {
                    id = itemId,
                    itemType = "note",
                    expectedRevision = 2,
                    envelopeJson = "{\"v\":1,\"ciphertext\":\"two\"}",
                    deleted = true,
                },
            },
        });
        deletePush.StatusCode.Should().Be(HttpStatusCode.OK);

        var firstPage = await client.GetAsync("/api/v1/sync/changes?since=0&limit=2");
        firstPage.StatusCode.Should().Be(HttpStatusCode.OK);
        using var firstPageJson = await ReadJsonAsync(firstPage);
        var firstData = firstPageJson.RootElement.GetProperty("data");
        firstData.GetProperty("items").GetArrayLength().Should().Be(1);
        var syncedItem = firstData.GetProperty("items")[0];
        syncedItem.GetProperty("id").GetGuid().Should().Be(itemId);
        syncedItem.GetProperty("syncSeq").GetInt64().Should().Be(3);
        syncedItem.GetProperty("deletedAt").ValueKind.Should().Be(JsonValueKind.String);
        firstData.GetProperty("nextCursor").GetInt64().Should().Be(3);
        firstData.GetProperty("hasMore").GetBoolean().Should().BeFalse();

        var secondPage = await client.GetAsync("/api/v1/sync/changes?since=3&limit=2");
        using var secondPageJson = await ReadJsonAsync(secondPage);
        var secondData = secondPageJson.RootElement.GetProperty("data");
        secondData.GetProperty("items").GetArrayLength().Should().Be(0);
        secondData.GetProperty("nextCursor").GetInt64().Should().Be(3);
        secondData.GetProperty("hasMore").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task Protected_endpoints_require_bearer_token_and_return_api_envelope()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var client = CreateClient(factory);

        var response = await client.GetAsync("/api/v1/auth/me");
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var json = await ReadJsonAsync(response);
        json.RootElement.GetProperty("success").GetBoolean().Should().BeFalse();
        json.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("unauthorized");

        var invalidLogin = await client.PostAsJsonAsync("/api/v1/auth/login", new
        {
            email = "nobody@example.com",
            password = "wrong",
        });
        invalidLogin.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Sync_and_vault_are_isolated_between_users()
    {
        using var factory = new WorkDeskApiFactory(useInMemory: true);
        using var firstClient = CreateClient(factory);
        using var secondClient = CreateClient(factory);

        await RegisterAsync(firstClient, "first@synthetic.example");
        await RegisterAsync(secondClient, "second@synthetic.example");
        var itemId = Guid.NewGuid();

        var firstPush = await firstClient.PostAsJsonAsync("/api/v1/sync/push", new
        {
            mutations = new[]
            {
                new
                {
                    id = itemId,
                    itemType = "secret",
                    expectedRevision = 0,
                    envelopeJson = "{\"v\":1,\"ciphertext\":\"first\"}",
                    deleted = false,
                },
            },
        });
        firstPush.StatusCode.Should().Be(HttpStatusCode.OK);

        var secondPull = await secondClient.GetAsync("/api/v1/sync/changes?since=0&limit=10");
        using var secondPullJson = await ReadJsonAsync(secondPull);
        secondPullJson.RootElement.GetProperty("data").GetProperty("items").GetArrayLength().Should().Be(0);

        var secondBootstrap = await secondClient.GetAsync("/api/v1/vault/bootstrap");
        using var secondBootstrapJson = await ReadJsonAsync(secondBootstrap);
        secondBootstrapJson.RootElement.GetProperty("data").GetProperty("configured").GetBoolean().Should().BeFalse();

        var hijackPush = await secondClient.PostAsJsonAsync("/api/v1/sync/push", new
        {
            mutations = new[]
            {
                new
                {
                    id = itemId,
                    itemType = "secret",
                    expectedRevision = 0,
                    envelopeJson = "{\"v\":1,\"ciphertext\":\"hijack\"}",
                    deleted = false,
                },
            },
        });
        hijackPush.StatusCode.Should().Be(HttpStatusCode.OK);
        using var hijackJson = await ReadJsonAsync(hijackPush);
        hijackJson.RootElement.GetProperty("data").GetProperty("applied").GetArrayLength().Should().Be(0);
        hijackJson.RootElement.GetProperty("data").GetProperty("conflicts")[0].GetProperty("envelopeJson").ValueKind
            .Should().Be(JsonValueKind.Null);
    }

    private static async Task RegisterAsync(HttpClient client, string email)
    {
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "correct horse battery staple",
            deviceName = "Device",
        });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var json = await ReadJsonAsync(response);
        var token = json.RootElement.GetProperty("data").GetProperty("accessToken").GetString()!;
        AttachBearer(client, token);
    }
}
