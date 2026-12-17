using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;
using WorkDesk.Core.Entities;
using WorkDesk.Data;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class WorkDeskDbContextModelTests
{
    private static WorkDeskDbContext CreateContext()
    {
        var options = new DbContextOptionsBuilder<WorkDeskDbContext>()
            .UseNpgsql("Host=127.0.0.1;Port=5432;Database=workdesk_model_test;Username=workdesk;Password=not-a-real-secret")
            .Options;
        return new WorkDeskDbContext(options);
    }

    [Fact]
    public void Model_maps_identity_users_and_devices_with_preserved_constraints()
    {
        using var context = CreateContext();
        var model = context.GetService<IDesignTimeModel>().Model;

        var users = model.FindEntityType(typeof(User));
        users.Should().NotBeNull();
        users!.GetSchema().Should().Be("identity");
        users.GetTableName().Should().Be("users");
        users.GetCheckConstraints().Should().ContainSingle(
            constraint => constraint.Name == "users_deleted_at_check"
                && constraint.Sql == "deleted_at IS NULL OR deleted_at >= created_at");
        users.FindProperty(nameof(User.Id))!.GetColumnName().Should().Be("id");
        users.FindProperty(nameof(User.Id))!.GetColumnType().Should().Be("uuid");
        users.FindProperty(nameof(User.Id))!.ValueGenerated.Should().Be(ValueGenerated.Never);
        users.FindProperty(nameof(User.CreatedAt))!.GetColumnName().Should().Be("created_at");
        users.FindProperty(nameof(User.CreatedAt))!.GetColumnType().Should().Be("timestamptz");
        users.FindProperty(nameof(User.CreatedAt))!.GetDefaultValueSql().Should().Be("now()");
        users.FindProperty(nameof(User.DeletedAt))!.IsNullable.Should().BeTrue();

        var devices = model.FindEntityType(typeof(Device));
        devices.Should().NotBeNull();
        devices!.GetSchema().Should().Be("identity");
        devices.GetTableName().Should().Be("devices");
        devices.GetCheckConstraints().Should().ContainSingle(
            constraint => constraint.Name == "devices_deleted_at_check"
                && constraint.Sql == "deleted_at IS NULL OR deleted_at >= created_at");
        devices.FindProperty(nameof(Device.UserId))!.GetColumnName().Should().Be("user_id");
        devices.FindProperty(nameof(Device.UserId))!.IsNullable.Should().BeFalse();

        var index = devices.GetIndexes().Should().ContainSingle().Subject;
        index.GetDatabaseName().Should().Be("devices_user_id_idx");
        index.IsUnique.Should().BeFalse();
        index.Properties.Should().ContainSingle(property => property.Name == nameof(Device.UserId));

        var foreignKey = devices.GetForeignKeys().Should().ContainSingle().Subject;
        foreignKey.PrincipalEntityType.Should().Be(users);
        foreignKey.GetConstraintName().Should().Be("devices_user_id_fkey");
        foreignKey.DeleteBehavior.Should().Be(DeleteBehavior.Restrict);
    }

    [Fact]
    public void Initial_migration_emits_expected_identity_schema_sql()
    {
        using var context = CreateContext();
        var migrator = context.GetService<IMigrator>();

        var script = migrator.GenerateScript();

        script.Should().Contain("CREATE SCHEMA identity;");
        script.Should().Contain("CREATE TABLE identity.users");
        script.Should().Contain("CREATE TABLE identity.devices");
        script.Should().Contain("users_deleted_at_check");
        script.Should().Contain("devices_deleted_at_check");
        script.Should().Contain("deleted_at IS NULL OR deleted_at >= created_at");
        script.Should().Contain("devices_user_id_fkey");
        script.Should().Contain("ON DELETE RESTRICT");
        script.Should().Contain("ON UPDATE RESTRICT");
        script.Should().Contain("CREATE INDEX devices_user_id_idx ON identity.devices (user_id)");
    }

    [Fact]
    public void Phase4A_migration_emits_auth_device_and_vault_schema_with_restrictive_foreign_keys()
    {
        using var context = CreateContext();
        var migrator = context.GetService<IMigrator>();

        var script = migrator.GenerateScript();

        script.Should().Contain("CREATE SCHEMA vault;");
        script.Should().Contain("CREATE TABLE identity.refresh_tokens");
        script.Should().Contain("CREATE TABLE vault.items");
        script.Should().Contain("users_email_idx");
        script.Should().Contain("refresh_tokens_token_hash_idx");
        script.Should().Contain("refresh_tokens_user_id_device_id_idx");
        script.Should().Contain("vault_items_user_id_sync_seq_idx");
        script.Should().Contain("vault_items_user_id_item_type_idx");
        script.Should().Contain("refresh_tokens_user_id_fkey");
        script.Should().Contain("refresh_tokens_device_id_fkey");
        script.Should().Contain("vault_items_user_id_fkey");
        script.Should().Contain("ON UPDATE RESTRICT");
    }

    [Fact]
    public void Model_maps_auth_and_vault_entities_with_expected_constraints()
    {
        using var context = CreateContext();
        var model = context.GetService<IDesignTimeModel>().Model;

        var users = model.FindEntityType(typeof(User))!;
        users.FindProperty(nameof(User.Email))!.GetMaxLength().Should().Be(320);
        users.FindProperty(nameof(User.PasswordHash))!.IsNullable.Should().BeFalse();
        users.FindProperty(nameof(User.VaultKdfSalt))!.GetMaxLength().Should().Be(128);
        users.FindProperty(nameof(User.VaultKdfParamsJson))!.GetColumnType().Should().Be("jsonb");
        users.FindProperty(nameof(User.EncryptedVaultKeyJson))!.GetColumnType().Should().Be("jsonb");
        users.GetIndexes().Should().Contain(index => index.IsUnique && index.GetDatabaseName() == "users_email_idx");

        var refreshTokens = model.FindEntityType(typeof(RefreshToken))!;
        refreshTokens.GetSchema().Should().Be("identity");
        refreshTokens.GetTableName().Should().Be("refresh_tokens");
        refreshTokens.FindProperty(nameof(RefreshToken.TokenHash))!.GetMaxLength().Should().Be(64);

        var vaultItems = model.FindEntityType(typeof(VaultItem))!;
        vaultItems.GetSchema().Should().Be("vault");
        vaultItems.GetTableName().Should().Be("items");
        vaultItems.FindProperty(nameof(VaultItem.EnvelopeJson))!.GetColumnType().Should().Be("jsonb");
        vaultItems.GetForeignKeys().Should().ContainSingle(fk => fk.DeleteBehavior == DeleteBehavior.Restrict);
    }
}
