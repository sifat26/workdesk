using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;
using WorkDesk.Services.Common;

namespace WorkDesk.Services.Vault;

public sealed record VaultBootstrapResult(
    bool Configured,
    string? VaultKdfSalt,
    string? VaultKdfParamsJson,
    string? EncryptedVaultKeyJson);

public sealed class VaultBootstrapService(WorkDeskDbContext database)
{
    private const int MaxSaltLength = 128;

    public async Task<VaultBootstrapResult> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var user = await database.Users.SingleOrDefaultAsync(
            candidate => candidate.Id == userId,
            cancellationToken);
        if (user is null) throw new EntityNotFoundException("User not found.");

        var configured = !string.IsNullOrWhiteSpace(user.VaultKdfSalt)
            && !string.IsNullOrWhiteSpace(user.VaultKdfParamsJson)
            && !string.IsNullOrWhiteSpace(user.EncryptedVaultKeyJson);
        return configured
            ? new VaultBootstrapResult(true, user.VaultKdfSalt, user.VaultKdfParamsJson, user.EncryptedVaultKeyJson)
            : new VaultBootstrapResult(false, null, null, null);
    }

    public async Task<VaultBootstrapResult> PutAsync(
        Guid userId,
        string? vaultKdfSalt,
        string? vaultKdfParamsJson,
        string? encryptedVaultKeyJson,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(vaultKdfSalt) || vaultKdfSalt.Length > MaxSaltLength)
            throw new DomainValidationException("Vault KDF salt is required and must be at most 128 characters.");
        var validSalt = vaultKdfSalt;
        var validParamsJson = JsonValidation.RequireJsonObject(
            vaultKdfParamsJson,
            "Vault KDF params must be a JSON object.");
        var validEncryptedKeyJson = JsonValidation.RequireJsonObject(
            encryptedVaultKeyJson,
            "Encrypted vault key must be a JSON object.");

        var user = await database.Users.SingleOrDefaultAsync(
            candidate => candidate.Id == userId,
            cancellationToken);
        if (user is null) throw new EntityNotFoundException("User not found.");

        user.VaultKdfSalt = validSalt;
        user.VaultKdfParamsJson = validParamsJson;
        user.EncryptedVaultKeyJson = validEncryptedKeyJson;
        await database.SaveChangesAsync(cancellationToken);

        return new VaultBootstrapResult(true, validSalt, validParamsJson, validEncryptedKeyJson);
    }
}
