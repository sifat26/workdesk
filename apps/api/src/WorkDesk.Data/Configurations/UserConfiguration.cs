using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using WorkDesk.Core.Entities;

namespace WorkDesk.Data.Configurations;

public sealed class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("users", "identity", table =>
            table.HasCheckConstraint(
                "users_deleted_at_check",
                "deleted_at IS NULL OR deleted_at >= created_at"));

        builder.HasKey(user => user.Id);

        builder.Property(user => user.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(user => user.Email)
            .HasColumnName("email")
            .HasMaxLength(320)
            .IsRequired();

        builder.Property(user => user.PasswordHash)
            .HasColumnName("password_hash")
            .HasMaxLength(512)
            .IsRequired();

        builder.Property(user => user.VaultKdfSalt)
            .HasColumnName("vault_kdf_salt")
            .HasMaxLength(128);

        builder.Property(user => user.VaultKdfParamsJson)
            .HasColumnName("vault_kdf_params_json")
            .HasColumnType("jsonb");

        builder.Property(user => user.EncryptedVaultKeyJson)
            .HasColumnName("encrypted_vault_key_json")
            .HasColumnType("jsonb");

        builder.Property(user => user.CreatedAt)
            .HasColumnName("created_at")
            .HasColumnType("timestamptz")
            .HasDefaultValueSql("now()")
            .IsRequired();

        builder.Property(user => user.DeletedAt)
            .HasColumnName("deleted_at")
            .HasColumnType("timestamptz");

        builder.HasIndex(user => user.Email)
            .IsUnique()
            .HasDatabaseName("users_email_idx");

        builder.HasMany(user => user.Devices)
            .WithOne(device => device.User)
            .HasForeignKey(device => device.UserId)
            .HasConstraintName("devices_user_id_fkey")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
