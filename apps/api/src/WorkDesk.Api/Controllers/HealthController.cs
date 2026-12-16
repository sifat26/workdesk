using Microsoft.AspNetCore.Mvc;
using WorkDesk.Services;

namespace WorkDesk.Api.Controllers;

public sealed record HealthResponse(string Status);

[ApiController]
[Route("api/v1/health")]
public sealed class HealthController(HealthService health) : ControllerBase
{
    [HttpGet("live")]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status200OK)]
    public ActionResult<HealthResponse> Live() => Ok(new HealthResponse("ok"));

    [HttpGet("ready")]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<HealthResponse>> Ready(CancellationToken cancellationToken)
        => await health.IsReadyAsync(cancellationToken)
            ? Ok(new HealthResponse("ready"))
            : StatusCode(StatusCodes.Status503ServiceUnavailable, new HealthResponse("not_ready"));
}
