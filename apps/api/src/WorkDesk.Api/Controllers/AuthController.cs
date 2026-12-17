using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using WorkDesk.Api.Contracts;
using WorkDesk.Api.Security;
using WorkDesk.Core.Contracts;
using WorkDesk.Core.Exceptions;
using WorkDesk.Services.Auth;

namespace WorkDesk.Api.Controllers;

[Route("api/v1/auth")]
public sealed class AuthController(AuthService auth, JwtSettings jwtSettings) : ApiControllerBase
{
    [HttpPost("register")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Register(
        [FromBody] RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var session = await auth.RegisterAsync(
            request.Email,
            request.Password,
            request.DeviceName,
            cancellationToken);
        SetRefreshCookie(session, jwtSettings);
        return Ok(ApiResponse<AuthResponse>.Ok(ToResponse(session)));
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status400BadRequest)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Login(
        [FromBody] LoginRequest request,
        CancellationToken cancellationToken)
    {
        var session = await auth.LoginAsync(
            request.Email,
            request.Password,
            request.DeviceId,
            request.DeviceName,
            cancellationToken);
        SetRefreshCookie(session, jwtSettings);
        return Ok(ApiResponse<AuthResponse>.Ok(ToResponse(session)));
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [ProducesResponseType<ApiResponse<AuthResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<AuthResponse>>> Refresh(CancellationToken cancellationToken)
    {
        try
        {
            var session = await auth.RefreshAsync(ReadRefreshTokenCookie(Request), cancellationToken);
            SetRefreshCookie(session, jwtSettings);
            return Ok(ApiResponse<AuthResponse>.Ok(ToResponse(session)));
        }
        catch (UnauthorizedException)
        {
            ClearRefreshCookie(jwtSettings);
            throw;
        }
    }

    [HttpPost("logout")]
    [Authorize]
    [ProducesResponseType<ApiResponse<bool>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<bool>>> Logout(CancellationToken cancellationToken)
    {
        await auth.LogoutAsync(User.GetUserId(), ReadRefreshTokenCookie(Request), cancellationToken);
        ClearRefreshCookie(jwtSettings);
        return Ok(ApiResponse<bool>.Ok(true));
    }

    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType<ApiResponse<MeResponse>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ApiResponse<object>>(StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ApiResponse<MeResponse>>> Me(CancellationToken cancellationToken)
    {
        var result = await auth.GetMeAsync(User.GetUserId(), User.GetDeviceId(), cancellationToken);
        return Ok(ApiResponse<MeResponse>.Ok(new MeResponse(
            result.UserId,
            result.Email,
            result.DeviceId,
            result.HasVaultBootstrap)));
    }

    private static AuthResponse ToResponse(AuthSession session) =>
        new(
            session.AccessToken,
            session.AccessTokenExpiresAt,
            session.UserId,
            session.Email,
            session.DeviceId,
            session.DeviceName,
            session.RefreshTokenExpiresAt);
}
