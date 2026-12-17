using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;
using WorkDesk.Services.Sync;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class SyncServiceTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 17, 12, 0, 0, TimeSpan.Zero);
    private const string EnvelopeA = "{\"v\":1,\"ciphertext\":\"aaa\"}";
    private const string EnvelopeB = "{\"v\":1,\"ciphertext\":\"bbb\"}";

    private static async Task<Guid> SeedUserAsync(WorkDeskDbContext database, string email)
    {
        var userId = Guid.NewGuid();
        database.Users.Add(new User { Id = userId, Email = email, PasswordHash = "hash", CreatedAt = Start });
        await database.SaveChangesAsync();
        return userId;
    }

    [Fact]
    public async Task Push_creates_updates_and_soft_deletes_with_monotonic_sequences()
    {
        using var database = TestSupport.CreateDatabase();
        var time = new FixedTimeProvider(Start);
        var service = new SyncService(database, time);
        var userId = await SeedUserAsync(database, "sync@example.com");
        var itemId = Guid.NewGuid();

        var created = await service.PushAsync(
            userId,
            [new SyncMutation(itemId, "note", 0, EnvelopeA, false)],
            CancellationToken.None);

        created.Conflicts.Should().BeEmpty();
        created.Applied.Should().ContainSingle();
        created.Applied[0].Id.Should().Be(itemId);
        created.Applied[0].Revision.Should().Be(1);
        created.Applied[0].SyncSeq.Should().Be(1);
        created.Applied[0].DeletedAt.Should().BeNull();
        created.ServerCursor.Should().Be(1);

        time.UtcNow = Start.AddMinutes(1);
        var updated = await service.PushAsync(
            userId,
            [new SyncMutation(itemId, "note", 1, EnvelopeB, false)],
            CancellationToken.None);

        updated.Conflicts.Should().BeEmpty();
        updated.Applied.Should().ContainSingle();
        updated.Applied[0].Revision.Should().Be(2);
        updated.Applied[0].SyncSeq.Should().Be(2);
        updated.Applied[0].EnvelopeJson.Should().Be(EnvelopeB);
        updated.Applied[0].UpdatedAt.Should().Be(time.UtcNow);
        updated.ServerCursor.Should().Be(2);

        var deleted = await service.PushAsync(
            userId,
            [new SyncMutation(itemId, "note", 2, EnvelopeB, true)],
            CancellationToken.None);

        deleted.Applied.Should().ContainSingle();
        deleted.Applied[0].Revision.Should().Be(3);
        deleted.Applied[0].DeletedAt.Should().Be(time.UtcNow);
        deleted.ServerCursor.Should().Be(3);

        var stored = await database.VaultItems.SingleAsync(item => item.Id == itemId);
        stored.Revision.Should().Be(3);
        stored.SyncSeq.Should().Be(3);
        stored.DeletedAt.Should().Be(time.UtcNow);
    }

    [Fact]
    public async Task Push_returns_conflict_without_overwriting_when_revision_mismatches()
    {
        using var database = TestSupport.CreateDatabase();
        var service = new SyncService(database, new FixedTimeProvider(Start));
        var userId = await SeedUserAsync(database, "conflict@example.com");
        var itemId = Guid.NewGuid();
        await service.PushAsync(userId, [new SyncMutation(itemId, "note", 0, EnvelopeA, false)], CancellationToken.None);

        var result = await service.PushAsync(
            userId,
            [new SyncMutation(itemId, "note", 5, EnvelopeB, true)],
            CancellationToken.None);

        result.Applied.Should().BeEmpty();
        result.Conflicts.Should().ContainSingle();
        result.Conflicts[0].Id.Should().Be(itemId);
        result.Conflicts[0].Revision.Should().Be(1);
        result.Conflicts[0].EnvelopeJson.Should().Be(EnvelopeA);
        result.Conflicts[0].DeletedAt.Should().BeNull();
        result.ServerCursor.Should().Be(1);

        var stored = await database.VaultItems.SingleAsync(item => item.Id == itemId);
        stored.Revision.Should().Be(1);
        stored.EnvelopeJson.Should().Be(EnvelopeA);
        stored.DeletedAt.Should().BeNull();
    }

    [Fact]
    public async Task Pull_paginates_with_cursor_includes_tombstones_and_clamps_limit()
    {
        using var database = TestSupport.CreateDatabase();
        var time = new FixedTimeProvider(Start);
        var service = new SyncService(database, time);
        var userId = await SeedUserAsync(database, "cursor@example.com");
        for (var index = 0; index < 5; index += 1)
        {
            var itemId = Guid.NewGuid();
            await service.PushAsync(
                userId,
                [new SyncMutation(itemId, index % 2 == 0 ? "note" : "secret", 0, EnvelopeA, false)],
                CancellationToken.None);
            time.UtcNow = time.UtcNow.AddSeconds(1);
        }

        var first = await service.GetChangesAsync(userId, 0, 2, CancellationToken.None);
        first.Items.Should().HaveCount(2);
        first.Items.Select(item => item.SyncSeq).Should().Equal(1L, 2L);
        first.NextCursor.Should().Be(2);
        first.HasMore.Should().BeTrue();

        var second = await service.GetChangesAsync(userId, first.NextCursor, 2, CancellationToken.None);
        second.Items.Select(item => item.SyncSeq).Should().Equal(3L, 4L);
        second.NextCursor.Should().Be(4);
        second.HasMore.Should().BeTrue();

        var third = await service.GetChangesAsync(userId, second.NextCursor, 2, CancellationToken.None);
        third.Items.Select(item => item.SyncSeq).Should().Equal(5L);
        third.NextCursor.Should().Be(5);
        third.HasMore.Should().BeFalse();

        var empty = await service.GetChangesAsync(userId, 5, 10, CancellationToken.None);
        empty.Items.Should().BeEmpty();
        empty.NextCursor.Should().Be(5);
        empty.HasMore.Should().BeFalse();

        var clampedLow = await service.GetChangesAsync(userId, 0, 0, CancellationToken.None);
        clampedLow.Items.Should().HaveCount(1);
        clampedLow.HasMore.Should().BeTrue();

        var invalidSince = () => service.GetChangesAsync(userId, -1, 10, CancellationToken.None);
        await invalidSince.Should().ThrowAsync<DomainValidationException>();
    }

    [Fact]
    public async Task Pull_includes_tombstones_and_isolates_users()
    {
        using var database = TestSupport.CreateDatabase();
        var service = new SyncService(database, new FixedTimeProvider(Start));
        var firstUser = await SeedUserAsync(database, "first@example.com");
        var secondUser = await SeedUserAsync(database, "second@example.com");
        var firstItem = Guid.NewGuid();
        var secondItem = Guid.NewGuid();
        await service.PushAsync(firstUser, [new SyncMutation(firstItem, "note", 0, EnvelopeA, false)], CancellationToken.None);
        await service.PushAsync(firstUser, [new SyncMutation(firstItem, "note", 1, EnvelopeA, true)], CancellationToken.None);
        await service.PushAsync(secondUser, [new SyncMutation(secondItem, "link", 0, EnvelopeB, false)], CancellationToken.None);

        var firstPull = await service.GetChangesAsync(firstUser, 0, 200, CancellationToken.None);
        firstPull.Items.Should().ContainSingle();
        firstPull.Items[0].DeletedAt.Should().NotBeNull();

        var secondPull = await service.GetChangesAsync(secondUser, 0, 200, CancellationToken.None);
        secondPull.Items.Should().ContainSingle(item => item.Id == secondItem);
        secondPull.Items[0].DeletedAt.Should().BeNull();

        var crossUserCreate = await service.PushAsync(
            secondUser,
            [new SyncMutation(firstItem, "note", 0, EnvelopeB, false)],
            CancellationToken.None);
        crossUserCreate.Applied.Should().BeEmpty();
        crossUserCreate.Conflicts.Should().ContainSingle(conflict => conflict.Revision == 0 && conflict.EnvelopeJson == null);
        (await database.VaultItems.CountAsync()).Should().Be(2);
    }

    [Fact]
    public async Task Push_validates_batch_limits_types_revisions_and_envelopes()
    {
        using var database = TestSupport.CreateDatabase();
        var service = new SyncService(database, new FixedTimeProvider(Start));
        var userId = await SeedUserAsync(database, "validation@example.com");

        var tooMany = Enumerable.Range(0, 101)
            .Select(index => new SyncMutation(Guid.NewGuid(), "note", 0, EnvelopeA, false))
            .ToList();
        var tooManyAct = () => service.PushAsync(userId, tooMany, CancellationToken.None);
        await tooManyAct.Should().ThrowAsync<DomainValidationException>();

        var invalidType = () => service.PushAsync(
            userId,
            [new SyncMutation(Guid.NewGuid(), "unknown", 0, EnvelopeA, false)],
            CancellationToken.None);
        await invalidType.Should().ThrowAsync<DomainValidationException>();

        var invalidEnvelope = () => service.PushAsync(
            userId,
            [new SyncMutation(Guid.NewGuid(), "note", 0, "not-json", false)],
            CancellationToken.None);
        await invalidEnvelope.Should().ThrowAsync<DomainValidationException>();

        var arrayEnvelope = () => service.PushAsync(
            userId,
            [new SyncMutation(Guid.NewGuid(), "note", 0, "[1,2,3]", false)],
            CancellationToken.None);
        await arrayEnvelope.Should().ThrowAsync<DomainValidationException>();

        var negativeRevision = () => service.PushAsync(
            userId,
            [new SyncMutation(Guid.NewGuid(), "note", -1, EnvelopeA, false)],
            CancellationToken.None);
        await negativeRevision.Should().ThrowAsync<DomainValidationException>();

        var updateMissing = await service.PushAsync(
            userId,
            [new SyncMutation(Guid.NewGuid(), "note", 2, EnvelopeA, false)],
            CancellationToken.None);
        updateMissing.Applied.Should().BeEmpty();
        updateMissing.Conflicts.Should().ContainSingle(conflict => conflict.Revision == 0);
    }

    [Fact]
    public async Task Push_handles_duplicate_ids_within_one_batch_sequentially()
    {
        using var database = TestSupport.CreateDatabase();
        var service = new SyncService(database, new FixedTimeProvider(Start));
        var userId = await SeedUserAsync(database, "batch@example.com");
        var itemId = Guid.NewGuid();

        var result = await service.PushAsync(
            userId,
            [
                new SyncMutation(itemId, "note", 0, EnvelopeA, false),
                new SyncMutation(itemId, "note", 1, EnvelopeB, false),
                new SyncMutation(itemId, "note", 0, EnvelopeA, true),
            ],
            CancellationToken.None);

        result.Applied.Should().HaveCount(2);
        result.Applied.Select(item => item.Revision).Should().Equal(1L, 2L);
        result.Applied.Select(item => item.SyncSeq).Should().Equal(1L, 2L);
        result.Conflicts.Should().ContainSingle(conflict => conflict.Revision == 2);
        result.ServerCursor.Should().Be(2);
    }

    [Fact]
    public async Task Concurrent_pushes_for_the_same_user_assign_unique_sequences()
    {
        var databaseName = $"workdesk-concurrency-{Guid.NewGuid():N}";
        var options = new DbContextOptionsBuilder<WorkDeskDbContext>()
            .UseInMemoryDatabase(databaseName)
            .Options;
        using var seedDatabase = new WorkDeskDbContext(options);
        var userId = Guid.NewGuid();
        seedDatabase.Users.Add(new User
        {
            Id = userId,
            Email = "concurrent@example.com",
            PasswordHash = "hash",
            CreatedAt = Start,
        });
        await seedDatabase.SaveChangesAsync();

        async Task<SyncPushResult> PushAsync(int index)
        {
            await using var context = new WorkDeskDbContext(options);
            var service = new SyncService(context, new FixedTimeProvider(Start));
            return await service.PushAsync(
                userId,
                [new SyncMutation(Guid.NewGuid(), "note", 0, EnvelopeA, false)],
                CancellationToken.None);
        }

        var results = await Task.WhenAll(Enumerable.Range(0, 6).Select(PushAsync));

        results.Select(result => result.Applied.Single().SyncSeq).Should().BeEquivalentTo([1L, 2L, 3L, 4L, 5L, 6L]);
        await using var verifyContext = new WorkDeskDbContext(options);
        var stored = await verifyContext.VaultItems.Where(item => item.UserId == userId).ToListAsync();
        stored.Should().HaveCount(6);
        stored.Select(item => item.SyncSeq).Should().OnlyHaveUniqueItems();
        stored.Select(item => item.SyncSeq).OrderBy(seq => seq).Should().Equal(1L, 2L, 3L, 4L, 5L, 6L);
    }
}
