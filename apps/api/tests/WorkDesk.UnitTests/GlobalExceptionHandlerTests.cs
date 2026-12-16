using System.Text.Json;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using WorkDesk.Api;
using WorkDesk.Core.Exceptions;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class GlobalExceptionHandlerTests
{
    private static async Task<(int StatusCode, JsonDocument Body, bool Handled)> HandleAsync(Exception exception)
    {
        var handler = new GlobalExceptionHandler();
        var context = new DefaultHttpContext();
        context.Response.Body = new MemoryStream();

        var handled = await handler.TryHandleAsync(context, exception, CancellationToken.None);
        context.Response.Body.Position = 0;
        var document = await JsonDocument.ParseAsync(context.Response.Body);
        return (context.Response.StatusCode, document, handled);
    }

    [Fact]
    public async Task Domain_exceptions_map_to_sanitized_bad_request_envelope()
    {
        var (statusCode, body, handled) = await HandleAsync(new DomainValidationException("sensitive domain detail"));

        handled.Should().BeTrue();
        statusCode.Should().Be(StatusCodes.Status400BadRequest);
        body.RootElement.GetProperty("success").GetBoolean().Should().BeFalse();
        body.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("invalid_request");
        body.RootElement.ToString().Should().NotContain("sensitive domain detail");
    }

    [Fact]
    public async Task Unexpected_exceptions_map_to_sanitized_internal_error_envelope()
    {
        var (statusCode, body, handled) = await HandleAsync(new InvalidOperationException("password=secret"));

        handled.Should().BeTrue();
        statusCode.Should().Be(StatusCodes.Status500InternalServerError);
        body.RootElement.GetProperty("success").GetBoolean().Should().BeFalse();
        body.RootElement.GetProperty("error").GetProperty("code").GetString().Should().Be("internal_error");
        body.RootElement.ToString().Should().NotContain("secret");
    }
}
