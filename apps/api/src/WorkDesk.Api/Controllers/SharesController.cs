using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkDesk.Api.Contracts;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Services.Shares;

namespace WorkDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/shares")]
public sealed class SharesController(SharesService shares) : ApiControllerBase
{
    [HttpPost]
    [ProducesResponseType<ApiResponse<ShareResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ApiResponse<ShareResponse>>> Create(
        [FromBody] CreateShareRequest request,
        CancellationToken cancellationToken)
    {
        var result = await shares.CreateAsync(
            User.GetUserId(),
            request.Ciphertext,
            request.Iv,
            request.HasPasscode,
            request.ExpiresInHours,
            request.Algorithm,
            request.Label,
            cancellationToken);
        return Ok(ApiResponse<ShareResponse>.Ok(ToResponse(result)));
    }

    [HttpGet]
    [ProducesResponseType<ApiResponse<IReadOnlyList<ShareResponse>>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<IReadOnlyList<ShareResponse>>>> List(
        CancellationToken cancellationToken)
    {
        var results = await shares.ListAsync(User.GetUserId(), cancellationToken);
        var response = results.Select(ToResponse).ToList();
        return Ok(ApiResponse<IReadOnlyList<ShareResponse>>.Ok(response));
    }

    [HttpPut("{slug}")]
    [ProducesResponseType<ApiResponse<ShareResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ApiResponse<ShareResponse>>> Update(
        string slug,
        [FromBody] UpdateShareRequest request,
        CancellationToken cancellationToken)
    {
        var result = await shares.UpdateAsync(
            User.GetUserId(),
            slug,
            request.Ciphertext,
            request.Iv,
            request.HasPasscode,
            request.ExpiresInHours,
            request.ClearExpiry,
            request.Algorithm,
            request.Label,
            cancellationToken,
            request.ExpiresAt);
        return Ok(ApiResponse<ShareResponse>.Ok(ToResponse(result)));
    }

    [HttpDelete("{slug}")]
    [ProducesResponseType<ApiResponse<bool>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status403Forbidden)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ApiResponse<bool>>> Delete(string slug, CancellationToken cancellationToken)
    {
        await shares.RevokeAsync(User.GetUserId(), slug, cancellationToken);
        return Ok(ApiResponse<bool>.Ok(true));
    }

    [HttpGet("{slug}")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<PublicShareResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ApiResponse<PublicShareResponse>>> GetPublic(
        string slug,
        CancellationToken cancellationToken)
    {
        Response.Headers["Cache-Control"] = "no-store";
        Response.Headers["Pragma"] = "no-cache";
        var result = await shares.GetPublicAsync(slug, cancellationToken);
        var response = new PublicShareResponse(
            result.Slug,
            result.Ciphertext,
            result.Iv,
            result.Algorithm,
            result.HasPasscode,
            result.ExpiresAt,
            result.UpdatedAt);
        return Ok(ApiResponse<PublicShareResponse>.Ok(response));
    }

    private static ShareResponse ToResponse(ShareMetadataResult result) =>
        new(
            result.Slug,
            result.HasPasscode,
            result.ExpiresAt,
            result.CreatedAt,
            result.UpdatedAt);
}
