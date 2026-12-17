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
