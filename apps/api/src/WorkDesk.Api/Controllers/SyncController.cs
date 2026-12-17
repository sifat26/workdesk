using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkDesk.Api.Contracts;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Services.Sync;

namespace WorkDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/sync")]
public sealed class SyncController(SyncService sync) : ControllerBase
{
    [HttpGet("changes")]
    [ProducesResponseType<ApiResponse<SyncPullResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<SyncPullResponse>>> Changes(
        [FromQuery] long since = 0,
        [FromQuery] int limit = 100,
        CancellationToken cancellationToken = default)
    {
        var result = await sync.GetChangesAsync(User.GetUserId(), since, limit, cancellationToken);
        var response = new SyncPullResponse(
            result.Items
                .Select(item => new SyncItemResponse(
                    item.Id,
                    item.ItemType,
                    item.Revision,
                    item.SyncSeq,
                    item.EnvelopeJson,
                    item.DeletedAt,
                    item.CreatedAt,
                    item.UpdatedAt))
                .ToList(),
            result.NextCursor,
            result.HasMore);
        return Ok(ApiResponse<SyncPullResponse>.Ok(response));
    }

    [HttpPost("push")]
    [ProducesResponseType<ApiResponse<SyncPushResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<SyncPushResponse>>> Push(
        [FromBody] SyncPushRequest request,
        CancellationToken cancellationToken)
    {
        var mutations = (request.Mutations ?? [])
            .Select(mutation => new SyncMutation(
                mutation.Id,
                mutation.ItemType ?? string.Empty,
                mutation.ExpectedRevision,
                mutation.EnvelopeJson ?? string.Empty,
                mutation.Deleted))
            .ToList();
        var result = await sync.PushAsync(User.GetUserId(), mutations, cancellationToken);
        var response = new SyncPushResponse(
            result.Applied
                .Select(item => new SyncAppliedResponse(
                    item.Id,
                    item.ItemType,
                    item.Revision,
                    item.SyncSeq,
                    item.EnvelopeJson,
                    item.DeletedAt,
                    item.UpdatedAt))
                .ToList(),
            result.Conflicts
                .Select(conflict => new SyncConflictResponse(
                    conflict.Id,
                    conflict.Revision,
                    conflict.EnvelopeJson,
                    conflict.DeletedAt))
                .ToList(),
            result.ServerCursor);
        return Ok(ApiResponse<SyncPushResponse>.Ok(response));
    }
}
