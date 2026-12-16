namespace WorkDesk.Core.Contracts;

public sealed record ApiError(string Code, string? Message = null);

public sealed record ApiResponse<T>(bool Success, T? Data, ApiError? Error)
{
    public static ApiResponse<T> Ok(T data) => new(true, data, null);

    public static ApiResponse<T> Fail(string code, string? message = null) =>
        new(false, default, new ApiError(code, message));
}
