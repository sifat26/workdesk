using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using WorkDesk.Core.Entities;

namespace WorkDesk.Data.Configurations;

public sealed class VaultItemConfiguration : IEntityTypeConfiguration<VaultItem>
{
    public void Configure(EntityTypeBuilder<VaultItem> builder)
    {
        builder.ToTable("items", "vault");

        builder.HasKey(item => item.Id);

        builder.Property(item => item.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(item => item.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(item => item.ItemType)
            .HasColumnName("item_type")
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(item => item.Revision)
            .HasColumnName("revision")
            .HasDefaultValue(1L)
            .IsRequired();

        builder.Property(item => item.SyncSeq)
            .HasColumnName("sync_seq")
            .IsRequired();

        builder.Property(item => item.EnvelopeJson)
            .HasColumnName("envelope_json")
            .HasColumnType("jsonb")
            .IsRequired();

        builder.Property(item => item.DeletedAt)
            .HasColumnName("deleted_at")
            .HasColumnType("timestamptz");

        builder.Property(item => item.CreatedAt)
            .HasColumnName("created_at")
            .HasColumnType("timestamptz")
            .HasDefaultValueSql("now()")
            .IsRequired();

        builder.Property(item => item.UpdatedAt)
            .HasColumnName("updated_at")
            .HasColumnType("timestamptz")
            .HasDefaultValueSql("now()")
            .IsRequired();

        builder.HasIndex(item => new { item.UserId, item.SyncSeq })
            .HasDatabaseName("vault_items_user_id_sync_seq_idx");

        builder.HasIndex(item => new { item.UserId, item.ItemType })
            .HasDatabaseName("vault_items_user_id_item_type_idx");

        builder.HasOne<User>()
            .WithMany(user => user.VaultItems)
            .HasForeignKey(item => item.UserId)
            .HasConstraintName("vault_items_user_id_fkey")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
