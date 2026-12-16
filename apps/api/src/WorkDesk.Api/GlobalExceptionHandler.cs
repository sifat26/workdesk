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
        context.Response.StatusCode = exception is DomainException ? StatusCodes.Status400BadRequest
            : StatusCodes.Status500InternalServerError;
        await context.Response.WriteAsJsonAsync(
            ApiResponse<object>.Fail(exception is DomainException ? "invalid_request" : "internal_error"),
            cancellationToken);
        return true;
    }
}
