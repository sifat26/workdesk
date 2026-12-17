using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkDesk.Api.Contracts;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Services.Devices;

namespace WorkDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/devices")]
public sealed class DevicesController(DeviceService devices) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<ApiResponse<IReadOnlyList<DeviceResponse>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<DeviceResponse>>>> List(CancellationToken cancellationToken)
    {
        var results = await devices.ListAsync(User.GetUserId(), cancellationToken);
        var response = results
            .Select(device => new DeviceResponse(
                device.Id,
                device.Name,
                device.CreatedAt,
                device.LastSeenAt,
                device.RevokedAt))
            .ToList();
        return Ok(ApiResponse<IReadOnlyList<DeviceResponse>>.Ok(response));
    }

    [HttpPost("enroll")]
    [ProducesResponseType<ApiResponse<DeviceResponse>>(StatusCodes.Status201Created)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<DeviceResponse>>> Enroll(
        [FromBody] EnrollDeviceRequest request,
        CancellationToken cancellationToken)
    {
        var deviceName = request.Name ?? request.DeviceName;
        var result = await devices.EnrollAsync(User.GetUserId(), deviceName ?? string.Empty, cancellationToken);
        var response = new DeviceResponse(
            result.Id,
            result.Name,
            result.CreatedAt,
            result.LastSeenAt,
            result.RevokedAt);
        return StatusCode(StatusCodes.Status201Created, ApiResponse<DeviceResponse>.Ok(response));
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType<ApiResponse<bool>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ApiResponse<bool>>> Revoke(Guid id, CancellationToken cancellationToken)
    {
        await devices.RevokeAsync(User.GetUserId(), id, cancellationToken);
        return Ok(ApiResponse<bool>.Ok(true));
    }
}
