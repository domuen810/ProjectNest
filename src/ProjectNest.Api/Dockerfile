FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY src/ProjectNest.Api/ProjectNest.Api.csproj src/ProjectNest.Api/
COPY src/ProjectNest.Application/ProjectNest.Application.csproj src/ProjectNest.Application/
COPY src/ProjectNest.Domain/ProjectNest.Domain.csproj src/ProjectNest.Domain/
COPY src/ProjectNest.Infrastructure/ProjectNest.Infrastructure.csproj src/ProjectNest.Infrastructure/
RUN dotnet restore src/ProjectNest.Api/ProjectNest.Api.csproj

COPY src/ src/
RUN dotnet publish src/ProjectNest.Api/ProjectNest.Api.csproj -c Release --no-restore -o /out

FROM build AS ef-tools
COPY dotnet-tools.json ./
RUN dotnet tool restore
ENTRYPOINT ["dotnet", "ef", "database", "update", "--project", "src/ProjectNest.Infrastructure", "--startup-project", "src/ProjectNest.Api"]

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
RUN mkdir -p /app/data/stored-files /home/app/.aspnet/DataProtection-Keys \
    && chown -R "$APP_UID" /app/data /home/app/.aspnet
COPY --from=build /out/ ./
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "ProjectNest.Api.dll"]
