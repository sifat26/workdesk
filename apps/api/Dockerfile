# syntax=docker/dockerfile:1.7

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY apps/api/Directory.Build.props apps/api/
COPY apps/api/WorkDesk.sln apps/api/
COPY apps/api/src/WorkDesk.Core/WorkDesk.Core.csproj apps/api/src/WorkDesk.Core/
COPY apps/api/src/WorkDesk.Data/WorkDesk.Data.csproj apps/api/src/WorkDesk.Data/
COPY apps/api/src/WorkDesk.Services/WorkDesk.Services.csproj apps/api/src/WorkDesk.Services/
COPY apps/api/src/WorkDesk.Api/WorkDesk.Api.csproj apps/api/src/WorkDesk.Api/

RUN dotnet restore apps/api/src/WorkDesk.Api/WorkDesk.Api.csproj

COPY apps/api/ apps/api/

RUN dotnet publish apps/api/src/WorkDesk.Api/WorkDesk.Api.csproj \
    --configuration Release \
    --no-restore \
    --output /app/publish \
    /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

USER root
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/publish .

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://0.0.0.0:8080 \
    WorkDesk__Host=0.0.0.0 \
    WorkDesk__Port=8080 \
    WorkDesk__AllowContainerNetworking=true \
    DOTNET_EnableDiagnostics=0

USER app
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=5 \
    CMD curl --fail --silent --show-error http://127.0.0.1:8080/api/v1/health/live || exit 1

ENTRYPOINT ["dotnet", "WorkDesk.Api.dll"]
