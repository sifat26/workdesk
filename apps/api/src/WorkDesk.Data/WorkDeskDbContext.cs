using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;

namespace WorkDesk.Data;

public sealed class WorkDeskDbContext(DbContextOptions<WorkDeskDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();

    public DbSet<Device> Devices => Set<Device>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<VaultItem> VaultItems => Set<VaultItem>();

    public DbSet<SharedDocument> SharedDocuments => Set<SharedDocument>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema("identity");
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(WorkDeskDbContext).Assembly);
    }
}
