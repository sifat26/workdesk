using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkDesk.Api.Contracts;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Services.Vault;

namespace WorkDesk.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/vault")]
public sealed class VaultController(VaultBootstrapService vault) : ControllerBase
{
    [HttpGet("bootstrap")]
    [ProducesResponseType<ApiResponse<VaultBootstrapResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<VaultBootstrapResponse>>> GetBootstrap(CancellationToken cancellationToken)
    {
        var result = await vault.GetAsync(User.GetUserId(), cancellationToken);
        return Ok(ApiResponse<VaultBootstrapResponse>.Ok(ToResponse(result)));
    }

    [HttpPut("bootstrap")]
    [ProducesResponseType<ApiResponse<VaultBootstrapResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<VaultBootstrapResponse>>> PutBootstrap(
        [FromBody] VaultBootstrapRequest request,
        CancellationToken cancellationToken)
    {
        var result = await vault.PutAsync(
            User.GetUserId(),
            request.VaultKdfSalt,
            request.VaultKdfParamsJson,
            request.EncryptedVaultKeyJson,
            cancellationToken);
        return Ok(ApiResponse<VaultBootstrapResponse>.Ok(ToResponse(result)));
    }

    private static VaultBootstrapResponse ToResponse(VaultBootstrapResult result) =>
        new(
            result.Configured,
            result.VaultKdfSalt,
            result.VaultKdfParamsJson,
            result.EncryptedVaultKeyJson);
}
