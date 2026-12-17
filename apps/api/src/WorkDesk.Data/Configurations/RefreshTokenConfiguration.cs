using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using WorkDesk.Core.Entities;

namespace WorkDesk.Data.Configurations;

public sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ToTable("refresh_tokens", "identity");

        builder.HasKey(token => token.Id);

        builder.Property(token => token.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(token => token.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(token => token.DeviceId)
            .HasColumnName("device_id")
            .IsRequired();

        builder.Property(token => token.TokenHash)
            .HasColumnName("token_hash")
            .HasMaxLength(64)
            .IsRequired();

        builder.Property(token => token.ExpiresAt)
            .HasColumnName("expires_at")
            .HasColumnType("timestamptz")
            .IsRequired();

        builder.Property(token => token.CreatedAt)
            .HasColumnName("created_at")
            .HasColumnType("timestamptz")
            .HasDefaultValueSql("now()")
            .IsRequired();

        builder.Property(token => token.RevokedAt)
            .HasColumnName("revoked_at")
            .HasColumnType("timestamptz");

        builder.Property(token => token.ReplacedByTokenId)
            .HasColumnName("replaced_by_token_id");

        builder.HasIndex(token => token.TokenHash)
            .IsUnique()
            .HasDatabaseName("refresh_tokens_token_hash_idx");

        builder.HasIndex(token => new { token.UserId, token.DeviceId })
            .HasDatabaseName("refresh_tokens_user_id_device_id_idx");

        builder.HasOne<User>()
            .WithMany(user => user.RefreshTokens)
            .HasForeignKey(token => token.UserId)
            .HasConstraintName("refresh_tokens_user_id_fkey")
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Device>()
            .WithMany(device => device.RefreshTokens)
            .HasForeignKey(token => token.DeviceId)
            .HasConstraintName("refresh_tokens_device_id_fkey")
            .OnDelete(DeleteBehavior.Restrict);
    }
}
