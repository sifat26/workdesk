using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Entities;

namespace WorkDesk.Data;

public sealed class WorkDeskDbContext(DbContextOptions<WorkDeskDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();

    public DbSet<Device> Devices => Set<Device>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.HasDefaultSchema("identity");
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(WorkDeskDbContext).Assembly);
    }
}
