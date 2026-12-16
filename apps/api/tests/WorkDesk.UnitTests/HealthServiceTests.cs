using FluentAssertions;
using NSubstitute;
using NSubstitute.ExceptionExtensions;
using WorkDesk.Core.Interfaces;
using WorkDesk.Services;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class HealthServiceTests
{
    [Fact]
    public async Task IsReadyAsync_returns_true_when_database_reports_ready()
    {
        var database = Substitute.For<IDatabaseReadiness>();
        database.IsReadyAsync(Arg.Any<CancellationToken>()).Returns(true);
        var service = new HealthService(database);

        var result = await service.IsReadyAsync(CancellationToken.None);

        result.Should().BeTrue();
        await database.Received(1).IsReadyAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task IsReadyAsync_returns_false_when_database_reports_not_ready()
    {
        var database = Substitute.For<IDatabaseReadiness>();
        database.IsReadyAsync(Arg.Any<CancellationToken>()).Returns(false);
        var service = new HealthService(database);

        var result = await service.IsReadyAsync(CancellationToken.None);

        result.Should().BeFalse();
    }

    [Fact]
    public async Task IsReadyAsync_returns_false_when_database_check_throws()
    {
        var database = Substitute.For<IDatabaseReadiness>();
        database.IsReadyAsync(Arg.Any<CancellationToken>())
            .ThrowsAsync(new InvalidOperationException("connection secret detail"));
        var service = new HealthService(database);

        var result = await service.IsReadyAsync(CancellationToken.None);

        result.Should().BeFalse();
    }
}
