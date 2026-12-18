namespace WorkDesk.Api.Contracts;

public sealed record CreateShareRequest(
    string? Ciphertext,
    string? Iv,
    bool HasPasscode,
    int? ExpiresInHours,
    string? Algorithm,
    string? Label);

public sealed record UpdateShareRequest(
    string? Ciphertext,
    string? Iv,
    bool? HasPasscode,
    int? ExpiresInHours,
    bool? ClearExpiry,
    string? Algorithm,
    string? Label,
    DateTimeOffset? ExpiresAt = null);

public sealed record ShareResponse(
    string Slug,
    bool HasPasscode,
    DateTimeOffset? ExpiresAt,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record PublicShareResponse(
    string Slug,
    string Ciphertext,
    string Iv,
    string Algorithm,
    bool HasPasscode,
    DateTimeOffset? ExpiresAt,
    DateTimeOffset UpdatedAt);
