using System.Security.Claims;
using WorkDesk.Core.Exceptions;
using WorkDesk.Api.Security;

namespace WorkDesk.Api.Security;

public static class ClaimsPrincipalExtensions
{
    public static Guid GetUserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirst("sub")?.Value;
        if (!Guid.TryParse(value, out var userId)) throw new UnauthorizedException();
        return userId;
    }

    public static Guid GetDeviceId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirst(JwtAccessTokenService.DeviceIdClaim)?.Value;
        if (!Guid.TryParse(value, out var deviceId)) throw new UnauthorizedException();
        return deviceId;
    }
}
