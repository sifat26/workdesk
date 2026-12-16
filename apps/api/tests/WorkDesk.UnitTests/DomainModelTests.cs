using Bogus;
using FluentAssertions;
using WorkDesk.Core.Contracts;
using WorkDesk.Core.Entities;
using WorkDesk.Core.Exceptions;
using Xunit;

namespace WorkDesk.UnitTests;

public sealed class DomainModelTests
{
    [Fact]
    public void Bogus_generates_synthetic_identity_metadata()
    {
        var userFaker = new Faker<User>()
            .RuleFor(user => user.Id, faker => faker.Random.Guid())
            .RuleFor(user => user.CreatedAt, faker => faker.Date.RecentOffset())
            .RuleFor(user => user.DeletedAt, _ => null);
        var user = userFaker.Generate();

        var deviceFaker = new Faker<Device>()
            .RuleFor(device => device.Id, faker => faker.Random.Guid())
            .RuleFor(device => device.UserId, user.Id)
            .RuleFor(device => device.CreatedAt, faker => faker.Date.RecentOffset())
            .RuleFor(device => device.DeletedAt, _ => null)
            .RuleFor(device => device.User, user);
        var device = deviceFaker.Generate();

        user.Id.Should().NotBeEmpty();
        device.UserId.Should().Be(user.Id);
        user.Devices.Should().BeEmpty();
    }

    [Fact]
    public void ApiResponse_exposes_success_and_failure_envelopes()
    {
        var ok = ApiResponse<string>.Ok("value");
        ok.Success.Should().BeTrue();
        ok.Data.Should().Be("value");
        ok.Error.Should().BeNull();

        var failure = ApiResponse<string>.Fail("invalid_request", "Invalid input.");
        failure.Success.Should().BeFalse();
        failure.Data.Should().BeNull();
        failure.Error.Should().Be(new ApiError("invalid_request", "Invalid input."));
    }

    [Fact]
    public void Domain_exceptions_carry_stable_error_codes()
    {
        new DomainValidationException("invalid").Code.Should().Be("validation_error");
        new EntityNotFoundException("missing").Code.Should().Be("not_found");
        new ConflictException("conflict").Code.Should().Be("conflict");
    }
}
