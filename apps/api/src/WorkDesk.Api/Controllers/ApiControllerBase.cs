using Microsoft.AspNetCore.Mvc;
using WorkDesk.Core.Exceptions;
using WorkDesk.Services.Auth;

namespace WorkDesk.Api.Controllers;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    protected const string RefreshTokenCookieName = "workdesk_refresh_token";
    protected const string RefreshTokenCookiePath = "/api/v1/auth";

    protected static string? ReadRefreshTokenCookie(HttpRequest request) =>
        request.Cookies.TryGetValue(RefreshTokenCookieName, out var token) ? token : null;

    protected void SetRefreshCookie(AuthSession session, JwtSettings jwtSettings)
    {
        Response.Cookies.Append(RefreshTokenCookieName, session.RefreshToken, BuildCookieOptions(session.RefreshTokenExpiresAt, jwtSettings));
    }

    protected void ClearRefreshCookie(JwtSettings jwtSettings)
    {
        Response.Cookies.Delete(RefreshTokenCookieName, BuildCookieOptions(null, jwtSettings));
    }

    private static CookieOptions BuildCookieOptions(DateTimeOffset? expiresAt, JwtSettings jwtSettings)
    {
        var options = new CookieOptions
        {
            HttpOnly = true,
            SameSite = Microsoft.AspNetCore.Http.SameSiteMode.Lax,
            Secure = jwtSettings.RequireHttpsCookie,
            Path = RefreshTokenCookiePath,
            IsEssential = true,
        };
        if (expiresAt.HasValue)
            options.Expires = expiresAt.Value;
        else
            options.MaxAge = TimeSpan.Zero;
        return options;
    }
}
