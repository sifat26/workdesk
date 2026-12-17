namespace WorkDesk.Core.Contracts;

public sealed record AccessToken(string Token, DateTimeOffset ExpiresAt);

public interface IAccessTokenService
{
    AccessToken Issue(Guid userId, string email, Guid deviceId);
}
