namespace WorkDesk.Core.Exceptions;

public abstract class DomainException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

public sealed class DomainValidationException(string message)
    : DomainException("validation_error", message);

public sealed class UnauthorizedException(string message = "Authentication is required.")
    : DomainException("unauthorized", message);

public sealed class EntityNotFoundException(string message)
    : DomainException("not_found", message);

public sealed class ConflictException(string message)
    : DomainException("conflict", message);

public sealed class ForbiddenException(string message = "You are not allowed to perform this action.")
    : DomainException("forbidden", message);

public sealed class RateLimitException(string message = "Too many requests. Try again later.")
    : DomainException("rate_limited", message);
