namespace WorkDesk.Api.Contracts;

public sealed record RegisterRequest(string? Email, string? Password, string? DeviceName);

public sealed record LoginRequest(string? Email, string? Password, Guid? DeviceId, string? DeviceName);

public sealed record AuthResponse(
    string AccessToken,
    DateTimeOffset ExpiresAt,
    Guid UserId,
    string Email,
    Guid DeviceId,
    string DeviceName,
    DateTimeOffset RefreshTokenExpiresAt);

public sealed record MeResponse(
    Guid UserId,
    string Email,
    Guid DeviceId,
    bool HasVaultBootstrap);

public sealed record DeviceResponse(
    Guid Id,
    string Name,
    DateTimeOffset CreatedAt,
    DateTimeOffset? LastSeenAt,
    DateTimeOffset? RevokedAt);

public sealed record EnrollDeviceRequest(string? Name, string? DeviceName);

public sealed record VaultBootstrapRequest(
    string? VaultKdfSalt,
    string? VaultKdfParamsJson,
    string? EncryptedVaultKeyJson);

public sealed record VaultBootstrapResponse(
    bool Configured,
    string? VaultKdfSalt,
    string? VaultKdfParamsJson,
    string? EncryptedVaultKeyJson);

public sealed record SyncMutationRequest(
    Guid Id,
    string? ItemType,
    long ExpectedRevision,
    string? EnvelopeJson,
    bool Deleted);

public sealed record SyncPushRequest(IReadOnlyList<SyncMutationRequest>? Mutations);

public sealed record SyncItemResponse(
    Guid Id,
    string ItemType,
    long Revision,
    long SyncSeq,
    string EnvelopeJson,
    DateTimeOffset? DeletedAt,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record SyncPullResponse(
    IReadOnlyList<SyncItemResponse> Items,
    long NextCursor,
    bool HasMore);

public sealed record SyncAppliedResponse(
    Guid Id,
    string ItemType,
    long Revision,
    long SyncSeq,
    string EnvelopeJson,
    DateTimeOffset? DeletedAt,
    DateTimeOffset UpdatedAt);

public sealed record SyncConflictResponse(
    Guid Id,
    long Revision,
    string? EnvelopeJson,
    DateTimeOffset? DeletedAt);

public sealed record SyncPushResponse(
    IReadOnlyList<SyncAppliedResponse> Applied,
    IReadOnlyList<SyncConflictResponse> Conflicts,
    long ServerCursor);
