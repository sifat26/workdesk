using Microsoft.EntityFrameworkCore;
using WorkDesk.Core.Interfaces;

namespace WorkDesk.Data;

public sealed class DatabaseReadiness(WorkDeskDbContext context) : IDatabaseReadiness
{
    public Task<bool> IsReadyAsync(CancellationToken cancellationToken) =>
        context.Database.CanConnectAsync(cancellationToken);
}
