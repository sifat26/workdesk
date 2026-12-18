using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using WorkDesk.Core.Entities;

namespace WorkDesk.Data.Configurations;

public sealed class SharedDocumentConfiguration : IEntityTypeConfiguration<SharedDocument>
{
    public const int MaxCiphertextLength = 1_048_576;

    public void Configure(EntityTypeBuilder<SharedDocument> builder)
    {
        builder.ToTable("shared_documents", "shares");

        builder.HasKey(share => share.Id);

        builder.Property(share => share.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(share => share.Slug)
            .HasColumnName("slug")
            .HasMaxLength(12)
            .IsRequired();

        builder.Property(share => share.OwnerUserId)
            .HasColumnName("owner_user_id")
            .IsRequired();

        builder.Property(share => share.Ciphertext)
            .HasColumnName("ciphertext")
            .HasMaxLength(MaxCiphertextLength)
            .IsRequired();

        builder.Property(share => share.Iv)
            .HasColumnName("iv")
            .HasMaxLength(64)
            .IsRequired();

        builder.Property(share => share.Algorithm)
            .HasColumnName("algorithm")
            .HasMaxLength(64)
            .HasDefaultValue("AES-256-GCM")
            .IsRequired();

        builder.Property(share => share.HasPasscode)
            .HasColumnName("has_passcode")
            .IsRequired();

        builder.Property(share => share.Label)
            .HasColumnName("label")
            .HasMaxLength(120)
            .HasDefaultValue("Encrypted document")
            .IsRequired();

        builder.Property(share => share.ExpiresAt)
            .HasColumnName("expires_at")
            .HasColumnType("timestamptz");

        builder.Property(share => share.CreatedAt)
            .HasColumnName("created_at")
            .HasColumnType("timestamptz")
            .HasDefaultValueSql("now()")
            .IsRequired();

        builder.Property(share => share.UpdatedAt)
            .HasColumnName("updated_at")
            .HasColumnType("timestamptz")
            .HasDefaultValueSql("now()")
            .IsRequired();

        builder.Property(share => share.IsRevoked)
            .HasColumnName("is_revoked")
            .IsRequired();

        builder.HasIndex(share => share.Slug)
            .IsUnique()
            .HasDatabaseName("shared_documents_slug_idx");

        builder.HasIndex(share => share.OwnerUserId)
            .HasDatabaseName("shared_documents_owner_user_id_idx");

        builder.HasOne<User>()
            .WithMany(user => user.SharedDocuments)
            .HasForeignKey(share => share.OwnerUserId)
            .HasConstraintName("shared_documents_owner_user_id_fkey")
            .OnDelete(DeleteBehavior.Cascade);
    }
}
