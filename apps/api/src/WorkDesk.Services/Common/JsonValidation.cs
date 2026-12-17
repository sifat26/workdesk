using System.Text.Json;
using WorkDesk.Core.Exceptions;

namespace WorkDesk.Services.Common;

internal static class JsonValidation
{
    public static bool IsJsonObject(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return false;
        try
        {
            using var document = JsonDocument.Parse(json);
            return document.RootElement.ValueKind == JsonValueKind.Object;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    public static string RequireJsonObject(string? json, string errorMessage)
    {
        if (!IsJsonObject(json)) throw new DomainValidationException(errorMessage);
        return json!;
    }
}
