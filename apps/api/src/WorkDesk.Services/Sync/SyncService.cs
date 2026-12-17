using System.Collections.Concurrent;
using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;
using WorkDesk.Services.Common;

namespace WorkDesk.Services.Sync;

public sealed record SyncMutation(
    Guid Id,
    string ItemType,
    long ExpectedRevision,
    string EnvelopeJson,
    bool Deleted);

public sealed record SyncItemResult(
    Guid Id,
    string ItemType,
    long Revision,
    long SyncSeq,
    string EnvelopeJson,
    DateTimeOffset? DeletedAt,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt);

public sealed record SyncPullResult(
    IReadOnlyList<SyncItemResult> Items,
    long NextCursor,
    bool HasMore);

public sealed record SyncAppliedResult(
    Guid Id,
    string ItemType,
    long Revision,
    long SyncSeq,
    string EnvelopeJson,
    DateTimeOffset? DeletedAt,
    DateTimeOffset UpdatedAt);

public sealed record SyncConflictResult(
    Guid Id,
    long Revision,
    string? EnvelopeJson,
    DateTimeOffset? DeletedAt);

public sealed record SyncPushResult(
    IReadOnlyList<SyncAppliedResult> Applied,
    IReadOnlyList<SyncConflictResult> Conflicts,
    long ServerCursor);

public sealed class SyncService(WorkDeskDbContext database, TimeProvider timeProvider)
{
    private const int MaxPushBatchSize = 100;
    private const int MinLimit = 1;
    private const int MaxLimit = 200;

    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> UserLocks = new();

    private static readonly HashSet<string> AllowedItemTypes = new(StringComparer.Ordinal)
    {
        "note",
        "link",
        "task",
        "secret",
    };

    public async Task<SyncPullResult> GetChangesAsync(
        Guid userId,
        long since,
        int limit,
        CancellationToken cancellationToken)
    {
        if (since < 0) throw new DomainValidationException("since must be non-negative.");
        var effectiveLimit = Math.Clamp(limit, MinLimit, MaxLimit);

        var rows = await database.VaultItems
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.SyncSeq > since)
            .OrderBy(item => item.SyncSeq)
            .Take(effectiveLimit + 1)
            .ToListAsync(cancellationToken);

        var hasMore = rows.Count > effectiveLimit;
        var page = hasMore ? rows.Take(effectiveLimit).ToList() : rows;
        var nextCursor = page.Count == 0 ? since : page[^1].SyncSeq;
        var items = page.Select(ToItemResult).ToList();
        return new SyncPullResult(items, nextCursor, hasMore);
    }

    public async Task<SyncPushResult> PushAsync(
        Guid userId,
        IReadOnlyList<SyncMutation> mutations,
        CancellationToken cancellationToken)
    {
        if (mutations.Count > MaxPushBatchSize)
            throw new DomainValidationException("Push batch must contain at most 100 mutations.");

        var now = timeProvider.GetUtcNow();
        var normalized = mutations.Select(ValidateAndNormalize).ToList();

        if (IsNpgsqlProvider())
        {
            var lockKey = BitConverter.ToInt64(userId.ToByteArray(), 0);
            await using var transaction = await database.Database.BeginTransactionAsync(cancellationToken);
            await database.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT pg_advisory_xact_lock({lockKey})",
                cancellationToken);
            var result = await ProcessPushAsync(userId, normalized, now, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return result;
        }

        var userLock = UserLocks.GetOrAdd(userId, _ => new SemaphoreSlim(1, 1));
        await userLock.WaitAsync(cancellationToken);
        try
        {
            return await ProcessPushAsync(userId, normalized, now, cancellationToken);
        }
        finally
        {
            userLock.Release();
        }
    }

    private bool IsNpgsqlProvider() =>
        database.Database.ProviderName?.Contains("Npgsql", StringComparison.OrdinalIgnoreCase) == true;

    private async Task<SyncPushResult> ProcessPushAsync(
        Guid userId,
        IReadOnlyList<SyncMutation> normalized,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var explicitIds = normalized
            .Where(mutation => mutation.Id != Guid.Empty)
            .Select(mutation => mutation.Id)
            .Distinct()
            .ToList();
        var foreignIds = explicitIds.Count == 0
            ? new HashSet<Guid>()
            : (await database.VaultItems
                .Where(item => explicitIds.Contains(item.Id) && item.UserId != userId)
                .Select(item => item.Id)
                .ToListAsync(cancellationToken)).ToHashSet();

        var trackedItems = explicitIds.Count == 0
            ? new List<VaultItem>()
            : await database.VaultItems
                .Where(item => item.UserId == userId && explicitIds.Contains(item.Id))
                .ToListAsync(cancellationToken);
        var itemsById = trackedItems.ToDictionary(item => item.Id);

        var currentSeq = await database.VaultItems
            .Where(item => item.UserId == userId)
            .OrderByDescending(item => item.SyncSeq)
            .Select(item => (long?)item.SyncSeq)
            .FirstOrDefaultAsync(cancellationToken) ?? 0;

        var applied = new List<SyncAppliedResult>();
        var conflicts = new List<SyncConflictResult>();

        foreach (var mutation in normalized)
        {
            var itemId = mutation.Id;
            if (itemId == Guid.Empty)
            {
                if (mutation.ExpectedRevision != 0)
                    throw new DomainValidationException("Item id is required for updates.");
                itemId = Guid.NewGuid();
            }

            if (foreignIds.Contains(itemId))
            {
                conflicts.Add(new SyncConflictResult(itemId, 0, null, null));
                continue;
            }

            if (itemsById.TryGetValue(itemId, out var existing))
            {
                if (mutation.ExpectedRevision != existing.Revision)
                {
                    conflicts.Add(new SyncConflictResult(
                        existing.Id,
                        existing.Revision,
                        existing.EnvelopeJson,
                        existing.DeletedAt));
                    continue;
                }

                existing.Revision += 1;
                existing.ItemType = mutation.ItemType;
                existing.EnvelopeJson = mutation.EnvelopeJson;
                existing.DeletedAt = mutation.Deleted ? existing.DeletedAt ?? now : null;
                existing.UpdatedAt = now;
                existing.SyncSeq = ++currentSeq;
                applied.Add(ToAppliedResult(existing));
                continue;
            }

            if (mutation.ExpectedRevision != 0)
            {
                conflicts.Add(new SyncConflictResult(itemId, 0, null, null));
                continue;
            }

            var created = new VaultItem
            {
                Id = itemId,
                UserId = userId,
                ItemType = mutation.ItemType,
                Revision = 1,
                SyncSeq = ++currentSeq,
                EnvelopeJson = mutation.EnvelopeJson,
                DeletedAt = mutation.Deleted ? now : null,
                CreatedAt = now,
                UpdatedAt = now,
            };
            await database.VaultItems.AddAsync(created, cancellationToken);
            itemsById[itemId] = created;
            applied.Add(ToAppliedResult(created));
        }

        await database.SaveChangesAsync(cancellationToken);
        return new SyncPushResult(applied, conflicts, currentSeq);
    }

    private static SyncMutation ValidateAndNormalize(SyncMutation mutation)
    {
        if (!AllowedItemTypes.Contains(mutation.ItemType))
            throw new DomainValidationException("Unsupported itemType.");
        if (mutation.ExpectedRevision < 0)
            throw new DomainValidationException("expectedRevision must be non-negative.");
        var envelopeJson = JsonValidation.RequireJsonObject(
            mutation.EnvelopeJson,
            "envelopeJson must be a JSON object.");
        return mutation with { EnvelopeJson = envelopeJson };
    }

    private static SyncItemResult ToItemResult(VaultItem item) =>
        new(
            item.Id,
            item.ItemType,
            item.Revision,
            item.SyncSeq,
            item.EnvelopeJson,
            item.DeletedAt,
            item.CreatedAt,
            item.UpdatedAt);

    private static SyncAppliedResult ToAppliedResult(VaultItem item) =>
        new(
            item.Id,
            item.ItemType,
            item.Revision,
            item.SyncSeq,
            item.EnvelopeJson,
            item.DeletedAt,
            item.UpdatedAt);
}
