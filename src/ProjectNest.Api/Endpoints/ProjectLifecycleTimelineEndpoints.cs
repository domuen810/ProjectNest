using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Endpoints;

public static class ProjectLifecycleTimelineEndpoints
{
    public static void MapProjectLifecycleTimelineEndpoints(this WebApplication app)
    {
        app.MapGet(
            "/api/projects/{id:guid}/timeline",
            async Task<Results<
                Ok<ProjectLifecycleTimelineView>,
                NotFound,
                ForbidHttpResult,
                UnauthorizedHttpResult>> (
                Guid id,
                ClaimsPrincipal principal,
                IProjectLifecycleTimelineService timelineService,
                CancellationToken cancellationToken) =>
            {
                if (!Guid.TryParse(
                        principal.FindFirstValue(ClaimTypes.NameIdentifier),
                        out var userId))
                {
                    return TypedResults.Unauthorized();
                }

                var canViewUnassignedProjects =
                    principal.IsInRole(SystemRoleCatalog.AdminCode) ||
                    principal.IsInRole(SystemRoleCatalog.ManagerCode);
                var result = await timelineService.GetAsync(
                    id,
                    userId,
                    canViewUnassignedProjects,
                    cancellationToken);

                return result.Status switch
                {
                    ProjectLifecycleTimelineQueryStatus.Success =>
                        TypedResults.Ok(
                            result.Timeline ??
                            throw new InvalidOperationException(
                                "A successful timeline query must contain a timeline.")),
                    ProjectLifecycleTimelineQueryStatus.Forbidden =>
                        TypedResults.Forbid(),
                    ProjectLifecycleTimelineQueryStatus.NotFound =>
                        TypedResults.NotFound(),
                    _ => throw new InvalidOperationException(
                        $"Unsupported timeline query result: {result.Status}.")
                };
            })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjectLifecycleTimeline")
            .WithSummary("Retrieve a project's lifecycle timeline")
            .WithDescription(
                "Returns persisted survey, drawing, production, workshop, and associated file metadata for a project.")
            .Produces<ProjectLifecycleTimelineView>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status401Unauthorized)
            .Produces(StatusCodes.Status403Forbidden)
            .Produces(StatusCodes.Status404NotFound);
    }
}
