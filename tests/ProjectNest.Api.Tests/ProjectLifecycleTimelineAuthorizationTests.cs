using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using ProjectNest.Api.Endpoints;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Tests;

public sealed class ProjectLifecycleTimelineAuthorizationTests
{
    [Fact]
    public async Task TimelineEndpoint_RequiresProjectViewPermission()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddScoped<
            IProjectLifecycleTimelineService,
            ProjectLifecycleTimelineService>();
        await using var app = builder.Build();
        app.MapProjectLifecycleTimelineEndpoints();

        var endpoint = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(source => source.Endpoints)
            .OfType<RouteEndpoint>()
            .Single(candidate =>
                candidate.RoutePattern.RawText == "/api/projects/{id:guid}/timeline");

        Assert.Contains(
            endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(),
            authorizationData =>
                authorizationData.Policy == SystemRoleCatalog.Permissions.ViewProjects);
    }
}
