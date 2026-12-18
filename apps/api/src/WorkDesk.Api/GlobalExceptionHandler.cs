using Microsoft.AspNetCore.Diagnostics;
using WorkDesk.Core.Contracts;
using WorkDesk.Core.Exceptions;

namespace WorkDesk.Api;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext context,
        Exception exception,
        CancellationToken cancellationToken)
    {
        // Domain messages and framework exceptions may contain input or connection details.
        var (statusCode, code) = exception switch
        {
            DomainValidationException => (StatusCodes.Status400BadRequest, "invalid_request"),
            UnauthorizedException => (StatusCodes.Status401Unauthorized, "unauthorized"),
            ForbiddenException => (StatusCodes.Status403Forbidden, "forbidden"),
            EntityNotFoundException => (StatusCodes.Status404NotFound, "not_found"),
            ConflictException => (StatusCodes.Status409Conflict, "conflict"),
            RateLimitException => (StatusCodes.Status429TooManyRequests, "rate_limited"),
            DomainException domain => (StatusCodes.Status400BadRequest, domain.Code),
            _ => (StatusCodes.Status500InternalServerError, "internal_error"),
        };
        context.Response.StatusCode = statusCode;
        await context.Response.WriteAsJsonAsync(
            ApiResponse<object>.Fail(code),
            cancellationToken);
        return true;
    }
}
