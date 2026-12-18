using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using WorkDesk.Services.Mail;
using Xunit;

namespace WorkDesk.IntegrationTests;

public sealed class MailIntegrationTests
{
    private sealed class FakeSmtpTransport : ISmtpTransport
    {
        private readonly object _gate = new();
        private readonly List<(SmtpConnectionOptions Options, SmtpMessage Message)> _sent = new();

        public IReadOnlyList<(SmtpConnectionOptions Options, SmtpMessage Message)> Sent
        {
            get
            {
                lock (_gate)
                    return _sent.ToList();
            }
        }

        public Task SendAsync(SmtpConnectionOptions options, SmtpMessage message, CancellationToken cancellationToken)
        {
            lock (_gate)
                _sent.Add((options, message));
            return Task.CompletedTask;
        }
    }

    private sealed class FixedDnsResolver(IPAddress[] addresses) : IDnsResolver
    {
        public Task<IPAddress[]> ResolveAsync(string host, CancellationToken cancellationToken) =>
            Task.FromResult(addresses);
    }

    private static HttpClient CreateClient(WorkDeskApiFactory factory) =>
        factory.CreateClient(new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactoryClientOptions
        {
            HandleCookies = false,
        });

    private static void AttachBearer(HttpClient client, string accessToken)
    {
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
    }

    private static async Task<string> RegisterAsync(HttpClient client, string email)
    {
        var response = await client.PostAsJsonAsync("/api/v1/auth/register", new
        {
            email,
            password = "correct horse battery staple",
            deviceName = "Mail Test",
        });
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var json = await ReadJsonAsync(response);
        var accessToken = json.RootElement.GetProperty("data").GetProperty("accessToken").GetString()!;
        AttachBearer(client, accessToken);
        return accessToken;
    }

    private static async Task<JsonDocument> ReadJsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync());

    private static Action<IServiceCollection> ReplaceMailDependencies(
        FakeSmtpTransport transport,
        IDnsResolver? dnsResolver = null) =>
        services =>
        {
            services.RemoveAll<ISmtpTransport>();
            services.AddSingleton<ISmtpTransport>(transport);
            if (dnsResolver is not null)
            {
                services.RemoveAll<IDnsResolver>();
                services.AddSingleton(dnsResolver);
            }
        };

    [Fact]
    public async Task Status_requires_auth_and_reports_mail_configuration()
    {
        using var factory = new WorkDeskApiFactory(
            useInMemory: true,
            settings: new Dictionary<string, string?>
            {
                ["Mail:Host"] = "smtp.example.com",
                ["Mail:Port"] = "2525",
                ["Mail:FromAddress"] = "noreply@example.com",
                ["Mail:FromName"] = "WorkDesk Test",
                ["Mail:AllowedSenders:0"] = "User@Example.com",
                ["Mail:MaxHtmlBytes"] = "1024",
                ["Mail:MaxRequestsPerMinute"] = "5",
                ["Mail:AllowCustomSmtp"] = "true",
            });
        using var client = CreateClient(factory);

        var unauthorized = await client.GetAsync("/api/v1/mail/status");
        unauthorized.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        using var unauthorizedJson = await ReadJsonAsync(unauthorized);
        unauthorizedJson.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("unauthorized");

        await RegisterAsync(client, "user@example.com");
        var response = await client.GetAsync("/api/v1/mail/status");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var json = await ReadJsonAsync(response);
        var data = json.RootElement.GetProperty("data");
        data.GetProperty("serverSmtpConfigured").GetBoolean().Should().BeTrue();
        data.GetProperty("userAllowedForServerSmtp").GetBoolean().Should().BeTrue();
        data.GetProperty("allowCustomSmtp").GetBoolean().Should().BeTrue();
        data.GetProperty("maxHtmlBytes").GetInt32().Should().Be(1024);
        data.GetProperty("maxRequestsPerMinute").GetInt32().Should().Be(5);
    }

    [Fact]
    public async Task Authorized_server_send_uses_mocked_transport()
    {
        var transport = new FakeSmtpTransport();
        using var factory = new WorkDeskApiFactory(
            useInMemory: true,
            settings: new Dictionary<string, string?>
            {
                ["Mail:Host"] = "smtp.example.com",
                ["Mail:Port"] = "587",
                ["Mail:UseSsl"] = "false",
                ["Mail:UseStartTls"] = "true",
                ["Mail:Username"] = "mailer",
                ["Mail:Password"] = "server-secret",
                ["Mail:FromAddress"] = "noreply@example.com",
                ["Mail:FromName"] = "WorkDesk Server",
                ["Mail:AllowedSenders:0"] = "user@example.com",
            },
            configureServices: ReplaceMailDependencies(transport));
        using var client = CreateClient(factory);
        await RegisterAsync(client, "user@example.com");

        var response = await client.PostAsJsonAsync("/api/v1/mail/send", new
        {
            to = new[] { "recipient@example.com" },
            cc = new[] { "cc@example.com" },
            subject = "Integration hello",
            html = "<p>Hello</p>",
            text = "Hello",
            replyTo = "reply@example.com",
        });

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var json = await ReadJsonAsync(response);
        json.RootElement.GetProperty("success").GetBoolean().Should().BeTrue();
        json.RootElement.GetProperty("data").GetProperty("sent").GetBoolean().Should().BeTrue();
        transport.Sent.Should().ContainSingle();
        var sent = transport.Sent.Single();
        sent.Options.Host.Should().Be("smtp.example.com");
        sent.Options.Port.Should().Be(587);
        sent.Options.UseSsl.Should().BeFalse();
        sent.Options.UseStartTls.Should().BeTrue();
        sent.Options.Username.Should().Be("mailer");
        sent.Options.Password.Should().Be("server-secret");
        sent.Options.FromAddress.Should().Be("noreply@example.com");
        sent.Options.FromName.Should().Be("WorkDesk Server");
        sent.Message.To.Should().Equal("recipient@example.com");
        sent.Message.Cc.Should().Equal("cc@example.com");
        sent.Message.Subject.Should().Be("Integration hello");
        sent.Message.Html.Should().Be("<p>Hello</p>");
        sent.Message.Text.Should().Be("Hello");
        sent.Message.ReplyTo.Should().Be("reply@example.com");
    }

    [Fact]
    public async Task Server_send_returns_forbidden_for_unlisted_sender()
    {
        var transport = new FakeSmtpTransport();
        using var factory = new WorkDeskApiFactory(
            useInMemory: true,
            settings: new Dictionary<string, string?>
            {
                ["Mail:Host"] = "smtp.example.com",
                ["Mail:FromAddress"] = "noreply@example.com",
                ["Mail:AllowedSenders:0"] = "someone@example.com",
            },
            configureServices: ReplaceMailDependencies(transport));
        using var client = CreateClient(factory);
        await RegisterAsync(client, "blocked@example.com");

        var response = await client.PostAsJsonAsync("/api/v1/mail/send", new
        {
            to = new[] { "recipient@example.com" },
            subject = "Blocked",
            html = "<p>Blocked</p>",
        });

        response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        using var json = await ReadJsonAsync(response);
        json.RootElement.GetProperty("success").GetBoolean().Should().BeFalse();
        json.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("forbidden");
        transport.Sent.Should().BeEmpty();
    }

    [Fact]
    public async Task Custom_smtp_blocks_ssrf_and_does_not_call_transport()
    {
        var transport = new FakeSmtpTransport();
        using var factory = new WorkDeskApiFactory(
            useInMemory: true,
            settings: new Dictionary<string, string?>
            {
                ["Mail:AllowCustomSmtp"] = "true",
            },
            configureServices: ReplaceMailDependencies(
                transport,
                new FixedDnsResolver(new[] { IPAddress.Parse("10.0.0.5") })));
        using var client = CreateClient(factory);
        await RegisterAsync(client, "custom@example.com");

        var literal = await client.PostAsJsonAsync("/api/v1/mail/send", new
        {
            to = new[] { "recipient@example.com" },
            subject = "Literal",
            html = "<p>Literal</p>",
            customSmtp = new
            {
                host = "127.0.0.1",
                port = 587,
                useSsl = false,
                useStartTls = true,
                username = "user",
                password = "secret",
                fromAddress = "sender@example.com",
                fromName = "Sender",
            },
        });
        literal.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var literalJson = await ReadJsonAsync(literal))
        {
            literalJson.RootElement.GetProperty("error").GetProperty("code").GetString()
                .Should().Be("invalid_request");
        }

        var resolvedPrivate = await client.PostAsJsonAsync("/api/v1/mail/send", new
        {
            to = new[] { "recipient@example.com" },
            subject = "Resolved",
            html = "<p>Resolved</p>",
            customSmtp = new
            {
                host = "smtp.example.com",
                port = 587,
                useSsl = false,
                useStartTls = true,
                username = "user",
                password = "secret",
                fromAddress = "sender@example.com",
                fromName = "Sender",
            },
        });
        resolvedPrivate.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        using (var resolvedJson = await ReadJsonAsync(resolvedPrivate))
        {
            resolvedJson.RootElement.GetProperty("error").GetProperty("code").GetString()
                .Should().Be("invalid_request");
        }

        transport.Sent.Should().BeEmpty();
    }

    [Fact]
    public async Task Send_returns_429_when_rate_limit_exceeded()
    {
        var transport = new FakeSmtpTransport();
        using var factory = new WorkDeskApiFactory(
            useInMemory: true,
            settings: new Dictionary<string, string?>
            {
                ["Mail:Host"] = "smtp.example.com",
                ["Mail:FromAddress"] = "noreply@example.com",
                ["Mail:AllowedSenders:0"] = "rate@example.com",
                ["Mail:MaxRequestsPerMinute"] = "1",
            },
            configureServices: ReplaceMailDependencies(transport));
        using var client = CreateClient(factory);
        await RegisterAsync(client, "rate@example.com");
        var payload = new
        {
            to = new[] { "recipient@example.com" },
            subject = "Rate",
            html = "<p>Rate</p>",
        };

        var first = await client.PostAsJsonAsync("/api/v1/mail/send", payload);
        first.StatusCode.Should().Be(HttpStatusCode.OK);

        var second = await client.PostAsJsonAsync("/api/v1/mail/send", payload);
        second.StatusCode.Should().Be(HttpStatusCode.TooManyRequests);
        using var json = await ReadJsonAsync(second);
        json.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("rate_limited");
        transport.Sent.Should().ContainSingle();
    }
}
