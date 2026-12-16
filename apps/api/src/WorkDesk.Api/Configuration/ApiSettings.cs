using System.Globalization;
using System.Net;
using Npgsql;

namespace WorkDesk.Api.Configuration;

public sealed record ApiSettings(string Host, int Port, bool DocsEnabled, string ConnectionString)
{
    public static ApiSettings Load(IConfiguration configuration, IHostEnvironment environment)
    {
        if (environment.EnvironmentName is not ("Development" or "Testing" or "Production"))
            throw new InvalidOperationException("Invalid ASPNETCORE_ENVIRONMENT.");

        var host = configuration["WorkDesk:Host"] ?? "127.0.0.1";
        if (!IPAddress.TryParse(host, out var address) || !IPAddress.IsLoopback(address))
            throw new InvalidOperationException("Invalid WorkDesk:Host.");
        var portValue = configuration["WorkDesk:Port"] ?? "3001";
        if (!portValue.All(char.IsAsciiDigit) || !int.TryParse(portValue, NumberStyles.None,
                CultureInfo.InvariantCulture, out var port) || port is < 1 or > 65535)
            throw new InvalidOperationException("Invalid WorkDesk:Port.");
        var docsValue = configuration["WorkDesk:DocsEnabled"] ?? "false";
        if (docsValue is not ("true" or "false") || (docsValue == "true" && !environment.IsDevelopment()))
            throw new InvalidOperationException("Invalid WorkDesk:DocsEnabled.");
        try
        {
            var connection = new NpgsqlConnectionStringBuilder(configuration.GetConnectionString("WorkDesk"));
            if (!IPAddress.TryParse(connection.Host, out var dbAddress) || !IPAddress.IsLoopback(dbAddress)
                || connection.Port is < 1 or > 65535 || string.IsNullOrWhiteSpace(connection.Database)
                || string.IsNullOrWhiteSpace(connection.Username) || string.IsNullOrWhiteSpace(connection.Password)
                || connection.PersistSecurityInfo || connection.IncludeErrorDetail)
                throw new ArgumentException();
            connection.Timeout = 2;
            connection.CommandTimeout = 2;
            connection.MaxPoolSize = 5;
            connection.ConnectionIdleLifetime = 10;
            connection.ConnectionPruningInterval = 10;
            return new(host, port, docsValue == "true", connection.ConnectionString);
        }
        catch (Exception exception) when (exception is ArgumentException or KeyNotFoundException)
        {
            throw new InvalidOperationException("Invalid ConnectionStrings:WorkDesk.");
        }
    }
}
