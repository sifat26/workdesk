using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using WorkDesk.Data;
using WorkDesk.Services.Shares;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class SharesServiceTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 18, 10, 0, 0, TimeSpan.Zero);
    private const string CiphertextOne = "AQIDBAUGBwgJCgsMDQ4PEA";
    private const string CiphertextTwo = "AQIDBAUGBwgJCgsMDQ4PEBESExQVFhcYGRobHB0eHyA";
    private const string IvOne = "AAECAwQFBgcICQoL";
    private const string IvTwo = "CgsMDQ4PEBESExQVFhc";

    private static (SharesService Service, WorkDeskDbContext Database, FixedTimeProvider Time) CreateService()
    {
        var database = TestSupport.CreateDatabase();
        var time = new FixedTimeProvider(Start);
        return (new SharesService(database, time), database, time);
    }

    private static Task<ShareMetadataResult> CreateValidAsync(
        SharesService service,
        Guid userId,
        int? expiresInHours = null,
        bool hasPasscode = false,
        string? algorithm = null,
        string? label = null)
    {
        return service.CreateAsync(
            userId,
            CiphertextOne,
            IvOne,
            hasPasscode,
            expiresInHours,
            algorithm,
            label,
            CancellationToken.None);
    }

    [Fact]
    public async Task Create_persists_encrypted_payload_and_returns_metadata_with_url_safe_unique_slugs()
    {
        var (service, database, time) = CreateService();
        var userId = Guid.NewGuid();

        var first = await CreateValidAsync(service, userId, expiresInHours: 2, hasPasscode: true);
        var second = await CreateValidAsync(service, userId);

        first.Slug.Should().MatchRegex("^[A-Za-z0-9_-]{12}$");
        second.Slug.Should().MatchRegex("^[A-Za-z0-9_-]{12}$");
        first.Slug.Should().NotBe(second.Slug);
        first.HasPasscode.Should().BeTrue();
        first.ExpiresAt.Should().Be(Start.AddHours(2));
        first.CreatedAt.Should().Be(Start);
        first.UpdatedAt.Should().Be(Start);
        second.ExpiresAt.Should().BeNull();
        second.HasPasscode.Should().BeFalse();
        typeof(ShareMetadataResult).GetProperty("Ciphertext").Should().BeNull();
        typeof(ShareMetadataResult).GetProperty("Iv").Should().BeNull();

        var storedFirst = await database.SharedDocuments.SingleAsync(share => share.Slug == first.Slug);
        var storedSecond = await database.SharedDocuments.SingleAsync(share => share.Slug == second.Slug);
        storedFirst.OwnerUserId.Should().Be(userId);
        storedFirst.Ciphertext.Should().Be(CiphertextOne);
        storedFirst.Iv.Should().Be(IvOne);
        storedFirst.Algorithm.Should().Be("AES-256-GCM");
        storedFirst.Label.Should().Be("Encrypted document");
        storedFirst.IsRevoked.Should().BeFalse();
        storedSecond.ExpiresAt.Should().BeNull();
    }

    [Fact]
    public async Task Create_trims_label_and_rejects_blank_label_to_default()
    {
        var (service, database, _) = CreateService();
        var userId = Guid.NewGuid();

        var trimmed = await service.CreateAsync(
            userId,
            CiphertextOne,
            IvOne,
            false,
            null,
            "  ",
            "  My document  ",
            CancellationToken.None);
        var blank = await service.CreateAsync(
            userId,
            CiphertextOne,
            IvOne,
            false,
            null,
            null,
            "   ",
            CancellationToken.None);

        var trimmedRow = await database.SharedDocuments.SingleAsync(share => share.Slug == trimmed.Slug);
        var blankRow = await database.SharedDocuments.SingleAsync(share => share.Slug == blank.Slug);
        trimmedRow.Label.Should().Be("My document");
        trimmedRow.Algorithm.Should().Be("AES-256-GCM");
        blankRow.Label.Should().Be("Encrypted document");
    }

    [Fact]
    public async Task List_returns_owner_non_revoked_metadata_newest_first_without_payload()
    {
        var (service, database, time) = CreateService();
        var ownerId = Guid.NewGuid();
        var otherId = Guid.NewGuid();

        var first = await CreateValidAsync(service, ownerId);
        time.UtcNow = Start.AddMinutes(1);
        var second = await CreateValidAsync(service, ownerId);
        time.UtcNow = Start.AddMinutes(2);
        var third = await CreateValidAsync(service, ownerId);
        await CreateValidAsync(service, otherId);
        time.UtcNow = Start.AddMinutes(3);
        await service.RevokeAsync(ownerId, second.Slug, CancellationToken.None);

        var listed = await service.ListAsync(ownerId, CancellationToken.None);

        listed.Select(item => item.Slug).Should().Equal(third.Slug, first.Slug);
        listed.Should().OnlyContain(item => item.CreatedAt <= time.UtcNow);
        listed.Select(item => item.Slug).Should().NotContain(second.Slug);
        typeof(ShareMetadataResult).GetProperties().Select(property => property.Name)
            .Should().NotContain(["Ciphertext", "Iv"]);

        time.UtcNow = Start.AddMinutes(4);
        await service.UpdateAsync(
            ownerId,
            first.Slug,
            CiphertextTwo,
            IvTwo,
            true,
            24,
            null,
            null,
            "Updated",
            CancellationToken.None);
        var reordered = await service.ListAsync(ownerId, CancellationToken.None);
        reordered.Select(item => item.Slug).Should().Equal(first.Slug, third.Slug);
        reordered[0].HasPasscode.Should().BeTrue();

        var stored = await database.SharedDocuments.SingleAsync(share => share.Slug == first.Slug);
        stored.Ciphertext.Should().Be(CiphertextTwo);
        stored.Iv.Should().Be(IvTwo);
    }

    [Fact]
    public async Task Update_owner_can_change_ciphertext_passcode_expiry_and_clear_expiry()
    {
        var (service, database, time) = CreateService();
        var ownerId = Guid.NewGuid();
        var created = await CreateValidAsync(service, ownerId);
        time.UtcNow = Start.AddHours(2);

        var updated = await service.UpdateAsync(
            ownerId,
            created.Slug,
            CiphertextTwo,
            IvTwo,
            true,
            24,
            null,
            "AES-256-GCM",
            "Updated label",
            CancellationToken.None);

        updated.Slug.Should().Be(created.Slug);
        updated.HasPasscode.Should().BeTrue();
        updated.ExpiresAt.Should().Be(time.UtcNow.AddHours(24));
        updated.CreatedAt.Should().Be(Start);
        updated.UpdatedAt.Should().Be(time.UtcNow);

        var stored = await database.SharedDocuments.SingleAsync(share => share.Slug == created.Slug);
        stored.Ciphertext.Should().Be(CiphertextTwo);
        stored.Iv.Should().Be(IvTwo);
        stored.Label.Should().Be("Updated label");
        stored.HasPasscode.Should().BeTrue();
        stored.ExpiresAt.Should().Be(time.UtcNow.AddHours(24));
        stored.UpdatedAt.Should().Be(time.UtcNow);

        time.UtcNow = time.UtcNow.AddHours(1);
        var cleared = await service.UpdateAsync(
            ownerId,
            created.Slug,
            null,
            null,
            null,
            null,
            true,
            null,
            null,
            CancellationToken.None);

        cleared.ExpiresAt.Should().BeNull();
        cleared.UpdatedAt.Should().Be(time.UtcNow);
        cleared.HasPasscode.Should().BeTrue();
        stored = await database.SharedDocuments.SingleAsync(share => share.Slug == created.Slug);
        stored.ExpiresAt.Should().BeNull();
        stored.Ciphertext.Should().Be(CiphertextTwo);
        stored.Label.Should().Be("Updated label");
    }

    [Fact]
    public async Task Update_and_revoke_reject_missing_revoked_and_non_owner_shares()
    {
        var (service, _, time) = CreateService();
        var ownerId = Guid.NewGuid();
        var otherId = Guid.NewGuid();
        var created = await CreateValidAsync(service, ownerId);

        var otherUpdate = () => service.UpdateAsync(
            otherId, created.Slug, null, null, null, null, null, null, "Hijack", CancellationToken.None);
        var otherDelete = () => service.RevokeAsync(otherId, created.Slug, CancellationToken.None);
        await otherUpdate.Should().ThrowAsync<ForbiddenException>();
        await otherDelete.Should().ThrowAsync<ForbiddenException>();

        var missingUpdate = () => service.UpdateAsync(
            ownerId, "missingSlug1", null, null, null, null, null, null, null, CancellationToken.None);
        var missingDelete = () => service.RevokeAsync(ownerId, "missingSlug1", CancellationToken.None);
        await missingUpdate.Should().ThrowAsync<EntityNotFoundException>();
        await missingDelete.Should().ThrowAsync<EntityNotFoundException>();

        time.UtcNow = Start.AddMinutes(5);
        await service.RevokeAsync(ownerId, created.Slug, CancellationToken.None);
        var revokedUpdate = () => service.UpdateAsync(
            ownerId, created.Slug, null, null, null, null, null, null, null, CancellationToken.None);
        var revokedDelete = () => service.RevokeAsync(ownerId, created.Slug, CancellationToken.None);
        await revokedUpdate.Should().ThrowAsync<EntityNotFoundException>();
        await revokedDelete.Should().ThrowAsync<EntityNotFoundException>();
    }

    [Fact]
    public async Task Public_fetch_returns_payload_until_revoked_or_expired()
    {
        var (service, _, time) = CreateService();
        var ownerId = Guid.NewGuid();
        var active = await service.CreateAsync(
            ownerId,
            CiphertextOne,
            IvOne,
            true,
            1,
            null,
            null,
            CancellationToken.None);

        var fetched = await service.GetPublicAsync(active.Slug, CancellationToken.None);
        fetched.Slug.Should().Be(active.Slug);
        fetched.Ciphertext.Should().Be(CiphertextOne);
        fetched.Iv.Should().Be(IvOne);
        fetched.Algorithm.Should().Be("AES-256-GCM");
        fetched.HasPasscode.Should().BeTrue();
        fetched.ExpiresAt.Should().Be(Start.AddHours(1));
        fetched.UpdatedAt.Should().Be(Start);

        time.UtcNow = Start.AddMinutes(10);
        await service.UpdateAsync(
            ownerId,
            active.Slug,
            CiphertextTwo,
            IvTwo,
            false,
            2,
            null,
            null,
            null,
            CancellationToken.None);
        var updated = await service.GetPublicAsync(active.Slug, CancellationToken.None);
        updated.Ciphertext.Should().Be(CiphertextTwo);
        updated.Iv.Should().Be(IvTwo);
        updated.HasPasscode.Should().BeFalse();
        updated.ExpiresAt.Should().Be(time.UtcNow.AddHours(2));
        updated.UpdatedAt.Should().Be(time.UtcNow);

        time.UtcNow = Start.AddHours(2).AddMinutes(10);
        var expired = () => service.GetPublicAsync(active.Slug, CancellationToken.None);
        await expired.Should().ThrowAsync<EntityNotFoundException>();

        var revocable = await CreateValidAsync(service, ownerId);
        await service.RevokeAsync(ownerId, revocable.Slug, CancellationToken.None);
        var revoked = () => service.GetPublicAsync(revocable.Slug, CancellationToken.None);
        await revoked.Should().ThrowAsync<EntityNotFoundException>();

        var missing = () => service.GetPublicAsync("missingSlug1", CancellationToken.None);
        await missing.Should().ThrowAsync<EntityNotFoundException>();
    }

    [Fact]
    public async Task Create_rejects_when_user_has_100_active_shares()
    {
        var (service, database, time) = CreateService();
        var userId = Guid.NewGuid();
        var shares = new List<SharedDocument>();
        for (var index = 0; index < 100; index++)
        {
            shares.Add(NewSeedShare(userId, $"a{index:D11}", Start, Start.AddHours(1), false));
        }
        shares.Add(NewSeedShare(userId, "r00000000000", Start, null, true));
        shares.Add(NewSeedShare(userId, "e00000000000", Start, Start, false));
        database.SharedDocuments.AddRange(shares);
        await database.SaveChangesAsync();

        var act = () => CreateValidAsync(service, userId);
        await act.Should().ThrowAsync<ConflictException>();
        var reviveExpired = () => service.UpdateAsync(userId, "e00000000000", null, null,
            null, null, true, null, null, CancellationToken.None);
        await reviveExpired.Should().ThrowAsync<ConflictException>();

        var expiring = await database.SharedDocuments.SingleAsync(share => share.Slug == "a00000000000");
        expiring.ExpiresAt = time.UtcNow;
        await database.SaveChangesAsync();
        var created = await CreateValidAsync(service, userId);
        created.Slug.Should().MatchRegex("^[A-Za-z0-9_-]{12}$");
    }

    [Fact]
    public async Task Create_validates_ciphertext_iv_expiry_label_and_algorithm()
    {
        var (service, _, _) = CreateService();
        var userId = Guid.NewGuid();
        var largePayload = new string('A', 1_048_577);

        var invalidRequests = new (string? Ciphertext, string? Iv, int? ExpiresInHours, string? Algorithm, string? Label)[]
        {
            (null, IvOne, null, null, null),
            ("", IvOne, null, null, null),
            ("abc=", IvOne, null, null, null),
            ("a+b", IvOne, null, null, null),
            ("a/b", IvOne, null, null, null),
            ("a b", IvOne, null, null, null),
            (largePayload, IvOne, null, null, null),
            (CiphertextOne, null, null, null, null),
            (CiphertextOne, "", null, null, null),
            (CiphertextOne, "   ", null, null, null),
            (CiphertextOne, new string('a', 65), null, null, null),
            (CiphertextOne, IvOne, 0, null, null),
            (CiphertextOne, IvOne, -1, null, null),
            (CiphertextOne, IvOne, 8761, null, null),
            (CiphertextOne, IvOne, null, "XChaCha20-Poly1305", null),
            (CiphertextOne, IvOne, null, new string('A', 65), null),
            (CiphertextOne, IvOne, null, null, new string('x', 121)),
            (CiphertextOne, IvOne, null, null, "bad\u0001label"),
        };

        foreach (var request in invalidRequests)
        {
            var act = () => service.CreateAsync(
                userId,
                request.Ciphertext,
                request.Iv,
                false,
                request.ExpiresInHours,
                request.Algorithm,
                request.Label,
                CancellationToken.None);
            await act.Should().ThrowAsync<DomainValidationException>();
        }

        var maxPayload = new string('A', 1_048_576);
        var atLimits = await service.CreateAsync(
            userId,
            maxPayload,
            new string('i', 64),
            false,
            8760,
            "AES-256-GCM",
            new string('L', 120),
            CancellationToken.None);
        atLimits.ExpiresAt.Should().Be(Start.AddHours(8760));
    }

    [Fact]
    public async Task Update_validates_partial_ciphertext_conflicting_expiry_and_field_limits()
    {
        var (service, database, _) = CreateService();
        var ownerId = Guid.NewGuid();
        var created = await CreateValidAsync(service, ownerId);

        var invalidUpdates = new (string? Ciphertext, string? Iv, int? ExpiresInHours, bool? ClearExpiry, string? Algorithm, string? Label)[]
        {
            (CiphertextTwo, null, null, null, null, null),
            (null, IvTwo, null, null, null, null),
            ("bad=", IvTwo, null, null, null, null),
            (CiphertextTwo, new string('i', 65), null, null, null, null),
            (null, null, 0, null, null, null),
            (null, null, 8761, null, null, null),
            (null, null, 24, true, null, null),
            (null, null, null, null, "AES-128-GCM", null),
            (null, null, null, null, null, new string('x', 121)),
            (null, null, null, null, null, "line\u0007break"),
        };

        foreach (var update in invalidUpdates)
        {
            var act = () => service.UpdateAsync(
                ownerId,
                created.Slug,
                update.Ciphertext,
                update.Iv,
                null,
                update.ExpiresInHours,
                update.ClearExpiry,
                update.Algorithm,
                update.Label,
                CancellationToken.None);
            await act.Should().ThrowAsync<DomainValidationException>();
        }

        var stored = await database.SharedDocuments.SingleAsync(share => share.Slug == created.Slug);
        stored.Ciphertext.Should().Be(CiphertextOne);
        stored.Iv.Should().Be(IvOne);
    }

    [Fact]
    public async Task Update_accepts_absolute_expiry_and_rejects_invalid_or_conflicting_dates()
    {
        var (service, _, time) = CreateService();
        var ownerId = Guid.NewGuid();
        var created = await CreateValidAsync(service, ownerId);
        var expiresAt = time.UtcNow.AddHours(3);
        var updated = await service.UpdateAsync(ownerId, created.Slug, null, null, null,
            null, null, null, null, CancellationToken.None, expiresAt);
        updated.ExpiresAt.Should().Be(expiresAt);

        foreach (var invalid in new[] { time.UtcNow, time.UtcNow.AddHours(8761) })
        {
            var act = () => service.UpdateAsync(ownerId, created.Slug, null, null, null,
                null, null, null, null, CancellationToken.None, invalid);
            await act.Should().ThrowAsync<DomainValidationException>();
        }
        var conflicting = () => service.UpdateAsync(ownerId, created.Slug, null, null, null,
            2, null, null, null, CancellationToken.None, expiresAt);
        await conflicting.Should().ThrowAsync<DomainValidationException>();
        var conflictingClear = () => service.UpdateAsync(ownerId, created.Slug, null, null, null,
            null, true, null, null, CancellationToken.None, expiresAt);
        await conflictingClear.Should().ThrowAsync<DomainValidationException>();
    }

    [Fact]
    public void Model_and_migration_map_managed_shares_with_cascade_owner_foreign_key()
    {
        var options = new DbContextOptionsBuilder<WorkDeskDbContext>()
            .UseNpgsql("Host=127.0.0.1;Port=5432;Database=workdesk_shares_model_test;Username=workdesk;Password=not-a-real-secret")
            .Options;
        using var context = new WorkDeskDbContext(options);
        context.Database.HasPendingModelChanges().Should().BeFalse();
        var model = context.GetService<IDesignTimeModel>().Model;

        var users = model.FindEntityType(typeof(User))!;
        users.GetNavigations().Should().Contain(navigation => navigation.Name == nameof(User.SharedDocuments) && navigation.IsCollection);

        var shares = model.FindEntityType(typeof(SharedDocument));
        shares.Should().NotBeNull();
        shares!.GetSchema().Should().Be("shares");
        shares.GetTableName().Should().Be("shared_documents");
        shares.FindProperty(nameof(SharedDocument.Id))!.GetColumnName().Should().Be("id");
        shares.FindProperty(nameof(SharedDocument.Id))!.ValueGenerated.Should().Be(ValueGenerated.Never);
        shares.FindProperty(nameof(SharedDocument.Slug))!.GetColumnName().Should().Be("slug");
        shares.FindProperty(nameof(SharedDocument.Slug))!.GetMaxLength().Should().Be(12);
        shares.FindProperty(nameof(SharedDocument.OwnerUserId))!.GetColumnName().Should().Be("owner_user_id");
        shares.FindProperty(nameof(SharedDocument.Ciphertext))!.GetMaxLength().Should().Be(1_048_576);
        shares.FindProperty(nameof(SharedDocument.Iv))!.GetMaxLength().Should().Be(64);
        shares.FindProperty(nameof(SharedDocument.Algorithm))!.GetMaxLength().Should().Be(64);
        shares.FindProperty(nameof(SharedDocument.Algorithm))!.GetDefaultValue().Should().Be("AES-256-GCM");
        shares.FindProperty(nameof(SharedDocument.Label))!.GetMaxLength().Should().Be(120);
        shares.FindProperty(nameof(SharedDocument.Label))!.GetDefaultValue().Should().Be("Encrypted document");
        shares.FindProperty(nameof(SharedDocument.ExpiresAt))!.GetColumnType().Should().Be("timestamptz");
        shares.FindProperty(nameof(SharedDocument.CreatedAt))!.GetColumnType().Should().Be("timestamptz");
        shares.FindProperty(nameof(SharedDocument.CreatedAt))!.GetDefaultValueSql().Should().Be("now()");
        shares.FindProperty(nameof(SharedDocument.UpdatedAt))!.GetDefaultValueSql().Should().Be("now()");
        shares.FindProperty(nameof(SharedDocument.IsRevoked))!.GetColumnName().Should().Be("is_revoked");

        var indexes = shares.GetIndexes().ToList();
        indexes.Should().Contain(index =>
            index.IsUnique
            && index.GetDatabaseName() == "shared_documents_slug_idx"
            && index.Properties.Select(property => property.Name).SequenceEqual(new[] { nameof(SharedDocument.Slug) }));
        indexes.Should().Contain(index =>
            !index.IsUnique
            && index.GetDatabaseName() == "shared_documents_owner_user_id_idx"
            && index.Properties.Select(property => property.Name).SequenceEqual(new[] { nameof(SharedDocument.OwnerUserId) }));

        var foreignKey = shares.GetForeignKeys().Should().ContainSingle().Subject;
        foreignKey.PrincipalEntityType.Should().Be(users);
        foreignKey.GetConstraintName().Should().Be("shared_documents_owner_user_id_fkey");
        foreignKey.DeleteBehavior.Should().Be(DeleteBehavior.Cascade);

        var script = context.GetService<IMigrator>().GenerateScript();
        script.Should().Contain("Phase16ManagedShares");
        script.Should().Contain("CREATE SCHEMA shares;");
        script.Should().Contain("CREATE TABLE shares.shared_documents");
        script.Should().Contain("character varying(1048576)");
        script.Should().Contain("AES-256-GCM");
        script.Should().Contain("Encrypted document");
        script.Should().Contain("CREATE UNIQUE INDEX shared_documents_slug_idx ON shares.shared_documents (slug);");
        script.Should().Contain("CREATE INDEX shared_documents_owner_user_id_idx ON shares.shared_documents (owner_user_id);");
        script.Should().Contain("shared_documents_owner_user_id_fkey");
        script.Should().Contain("ON DELETE CASCADE");
    }

    private static SharedDocument NewSeedShare(
        Guid userId,
        string slug,
        DateTimeOffset createdAt,
        DateTimeOffset? expiresAt,
        bool revoked) =>
        new()
        {
            Id = Guid.NewGuid(),
            Slug = slug,
            OwnerUserId = userId,
            Ciphertext = CiphertextOne,
            Iv = IvOne,
            Algorithm = "AES-256-GCM",
            HasPasscode = false,
            Label = "Encrypted document",
            ExpiresAt = expiresAt,
            CreatedAt = createdAt,
            UpdatedAt = createdAt,
            IsRevoked = revoked,
        };
}
