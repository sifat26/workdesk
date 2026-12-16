using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace WorkDesk.Data;

public sealed class WorkDeskDbContextFactory : IDesignTimeDbContextFactory<WorkDeskDbContext>
{
    public WorkDeskDbContext CreateDbContext(string[] args)
    {
        var options = new DbContextOptionsBuilder<WorkDeskDbContext>()
            .UseNpgsql("Host=127.0.0.1;Port=5432;Database=workdesk_design;Username=workdesk;Password=design_only")
            .Options;
        return new WorkDeskDbContext(options);
    }
}
