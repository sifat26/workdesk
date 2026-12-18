using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;

namespace WorkDesk.Services.Shares;

public sealed record ShareMetadataResult(
    string Slug,
    bool HasPasscode,
    DateTimeOffset? ExpiresAt,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record PublicShareResult(
    string Slug,
    string Ciphertext,
    string Iv,
    string Algorithm,
    bool HasPasscode,
    DateTimeOffset? ExpiresAt,
    DateTimeOffset UpdatedAt);

public sealed class SharesService(WorkDeskDbContext database, TimeProvider timeProvider)
{
    private const int MaxCiphertextLength = 1_048_576;
    private const int MaxIvLength = 64;
    private const int MaxAlgorithmLength = 64;
    private const int MaxLabelLength = 120;
    private const int MaxActiveSharesPerUser = 100;
    private const int MinExpiresInHours = 1;
    private const int MaxExpiresInHours = 8760;
    private const int SlugByteLength = 9;
    private const int MaxSlugAttempts = 8;
    private const string DefaultAlgorithm = "AES-256-GCM";
    private const string DefaultLabel = "Encrypted document";

    public async Task<ShareMetadataResult> CreateAsync(
        Guid userId,
        string? ciphertext,
        string? iv,
        bool hasPasscode,
        int? expiresInHours,
        string? algorithm,
        string? label,
        CancellationToken cancellationToken)
    {
        var validCiphertext = ValidateCiphertext(ciphertext);
        var validIv = ValidateIv(iv);
        var validAlgorithm = NormalizeAlgorithm(algorithm);
        var validLabel = NormalizeLabel(label);
        var now = timeProvider.GetUtcNow();
        var expiresAt = ResolveNewExpiry(expiresInHours, now);

        var activeCount = await database.SharedDocuments.CountAsync(
            share => share.OwnerUserId == userId
                && !share.IsRevoked
                && (share.ExpiresAt == null || share.ExpiresAt > now),
            cancellationToken);
        if (activeCount >= MaxActiveSharesPerUser)
            throw new ConflictException("Active share limit reached.");

        for (var attempt = 0; attempt < MaxSlugAttempts; attempt++)
        {
            var slug = GenerateSlug();
            if (await database.SharedDocuments.AnyAsync(share => share.Slug == slug, cancellationToken))
                continue;

            var share = new SharedDocument
            {
                Id = Guid.NewGuid(),
                Slug = slug,
                OwnerUserId = userId,
                Ciphertext = validCiphertext,
                Iv = validIv,
                Algorithm = validAlgorithm,
                HasPasscode = hasPasscode,
                Label = validLabel,
                ExpiresAt = expiresAt,
                CreatedAt = now,
                UpdatedAt = now,
                IsRevoked = false,
            };

            database.SharedDocuments.Add(share);
            try
            {
                await database.SaveChangesAsync(cancellationToken);
                return ToMetadata(share);
            }
            catch (DbUpdateException exception) when (IsSlugCollision(exception))
            {
                database.Entry(share).State = EntityState.Detached;
            }
        }

        throw new ConflictException("Unable to allocate a unique share slug.");
    }

    public async Task<IReadOnlyList<ShareMetadataResult>> ListAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var shares = await database.SharedDocuments
            .AsNoTracking()
            .Where(share => share.OwnerUserId == userId && !share.IsRevoked)
            .OrderByDescending(share => share.UpdatedAt)
            .ThenByDescending(share => share.CreatedAt)
            .ToListAsync(cancellationToken);
        return shares.Select(ToMetadata).ToList();
    }

    public async Task<ShareMetadataResult> UpdateAsync(
        Guid userId,
        string slug,
        string? ciphertext,
        string? iv,
        bool? hasPasscode,
        int? expiresInHours,
        bool? clearExpiry,
        string? algorithm,
        string? label,
        CancellationToken cancellationToken,
        DateTimeOffset? expiresAt = null)
    {
        var hasCiphertext = ciphertext is not null;
        var hasIv = iv is not null;
        if (hasCiphertext != hasIv)
            throw new DomainValidationException("Both ciphertext and iv are required when updating encrypted content.");

        string? validCiphertext = null;
        string? validIv = null;
        if (hasCiphertext)
        {
            validCiphertext = ValidateCiphertext(ciphertext);
            validIv = ValidateIv(iv);
        }

        if (expiresInHours.HasValue && clearExpiry == true)
            throw new DomainValidationException("expiresInHours and clearExpiry cannot both be provided.");
        if (expiresInHours.HasValue)
            ValidateExpiryHours(expiresInHours.Value);

        var validAlgorithm = algorithm is null ? null : NormalizeAlgorithm(algorithm);
        var validLabel = label is null ? null : NormalizeLabel(label);

        var share = await GetOwnedShareForMutationAsync(userId, slug, cancellationToken);
        var now = timeProvider.GetUtcNow();
        if (expiresAt.HasValue)
        {
            if (expiresInHours.HasValue || clearExpiry == true)
                throw new DomainValidationException("Only one expiry option may be provided.");
            if (expiresAt.Value <= now || expiresAt.Value > now.AddHours(MaxExpiresInHours))
                throw new DomainValidationException("expiresAt must be in the future and within one year.");
        }
        if (share.ExpiresAt <= now && (expiresInHours.HasValue || expiresAt.HasValue || clearExpiry == true))
        {
            var activeCount = await database.SharedDocuments.CountAsync(
                candidate => candidate.OwnerUserId == userId && !candidate.IsRevoked
                    && (candidate.ExpiresAt == null || candidate.ExpiresAt > now), cancellationToken);
            if (activeCount >= MaxActiveSharesPerUser)
                throw new ConflictException("Active share limit reached.");
        }

        if (hasCiphertext)
        {
            share.Ciphertext = validCiphertext!;
            share.Iv = validIv!;
        }
        if (hasPasscode.HasValue)
            share.HasPasscode = hasPasscode.Value;
        if (expiresInHours.HasValue)
            share.ExpiresAt = now.AddHours(expiresInHours.Value);
        else if (expiresAt.HasValue)
            share.ExpiresAt = expiresAt.Value.ToUniversalTime();
        else if (clearExpiry == true)
            share.ExpiresAt = null;
        if (validAlgorithm is not null)
            share.Algorithm = validAlgorithm;
        if (validLabel is not null)
            share.Label = validLabel;
        share.UpdatedAt = now;

        await database.SaveChangesAsync(cancellationToken);
        return ToMetadata(share);
    }

    public async Task RevokeAsync(Guid userId, string slug, CancellationToken cancellationToken)
    {
        var share = await GetOwnedShareForMutationAsync(userId, slug, cancellationToken);
        share.IsRevoked = true;
        share.UpdatedAt = timeProvider.GetUtcNow();
        await database.SaveChangesAsync(cancellationToken);
    }

    public async Task<PublicShareResult> GetPublicAsync(string slug, CancellationToken cancellationToken)
    {
        var share = await database.SharedDocuments
            .AsNoTracking()
            .SingleOrDefaultAsync(candidate => candidate.Slug == slug, cancellationToken);
        if (share is null || share.IsRevoked)
            throw new EntityNotFoundException("Share not found.");

        var now = timeProvider.GetUtcNow();
        if (share.ExpiresAt.HasValue && share.ExpiresAt.Value <= now)
            throw new EntityNotFoundException("Share not found.");

        return new PublicShareResult(
            share.Slug,
            share.Ciphertext,
            share.Iv,
            share.Algorithm,
            share.HasPasscode,
            share.ExpiresAt,
            share.UpdatedAt);
    }

    private async Task<SharedDocument> GetOwnedShareForMutationAsync(
        Guid userId,
        string slug,
        CancellationToken cancellationToken)
    {
        var share = await database.SharedDocuments
            .SingleOrDefaultAsync(candidate => candidate.Slug == slug, cancellationToken);
        if (share is null || share.IsRevoked)
            throw new EntityNotFoundException("Share not found.");
        if (share.OwnerUserId != userId)
            throw new ForbiddenException();
        return share;
    }

    private static DateTimeOffset? ResolveNewExpiry(int? expiresInHours, DateTimeOffset now)
    {
        if (!expiresInHours.HasValue) return null;
        ValidateExpiryHours(expiresInHours.Value);
        return now.AddHours(expiresInHours.Value);
    }

    private static void ValidateExpiryHours(int expiresInHours)
    {
        if (expiresInHours < MinExpiresInHours || expiresInHours > MaxExpiresInHours)
            throw new DomainValidationException("expiresInHours must be between 1 and 8760.");
    }

    private static string ValidateCiphertext(string? ciphertext)
    {
        if (string.IsNullOrEmpty(ciphertext))
            throw new DomainValidationException("Ciphertext is required.");
        if (ciphertext.Length > MaxCiphertextLength)
            throw new DomainValidationException("Ciphertext must be at most 1048576 characters.");
        if (!IsBase64Url(ciphertext))
            throw new DomainValidationException("Ciphertext must be URL-safe base64.");
        return ciphertext;
    }

    private static string ValidateIv(string? iv)
    {
        if (string.IsNullOrWhiteSpace(iv))
            throw new DomainValidationException("Iv is required.");
        if (iv.Length > MaxIvLength)
            throw new DomainValidationException("Iv must be at most 64 characters.");
        if (iv.Any(char.IsControl))
            throw new DomainValidationException("Iv must not contain control characters.");
        return iv;
    }

    private static string NormalizeAlgorithm(string? algorithm)
    {
        if (string.IsNullOrWhiteSpace(algorithm)) return DefaultAlgorithm;
        var trimmed = algorithm.Trim();
        if (trimmed.Length > MaxAlgorithmLength)
            throw new DomainValidationException("Algorithm must be at most 64 characters.");
        if (!string.Equals(trimmed, DefaultAlgorithm, StringComparison.Ordinal))
            throw new DomainValidationException("Unsupported encryption algorithm.");
        return trimmed;
    }

    private static string NormalizeLabel(string? label)
    {
        if (string.IsNullOrWhiteSpace(label)) return DefaultLabel;
        var trimmed = label.Trim();
        if (trimmed.Length > MaxLabelLength)
            throw new DomainValidationException("Label must be at most 120 characters.");
        if (trimmed.Any(char.IsControl))
            throw new DomainValidationException("Label must not contain control characters.");
        return trimmed;
    }

    private static bool IsBase64Url(string value)
    {
        foreach (var character in value)
        {
            var valid = character is >= 'A' and <= 'Z'
                or >= 'a' and <= 'z'
                or >= '0' and <= '9'
                or '-'
                or '_';
            if (!valid) return false;
        }
        return true;
    }

    private static string GenerateSlug()
    {
        Span<byte> bytes = stackalloc byte[SlugByteLength];
        RandomNumberGenerator.Fill(bytes);
        return Convert.ToBase64String(bytes)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    private static bool IsSlugCollision(DbUpdateException exception) =>
        exception.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };

    private static ShareMetadataResult ToMetadata(SharedDocument share) =>
        new(
            share.Slug,
            share.HasPasscode,
            share.ExpiresAt,
            share.CreatedAt,
            share.UpdatedAt);
}
