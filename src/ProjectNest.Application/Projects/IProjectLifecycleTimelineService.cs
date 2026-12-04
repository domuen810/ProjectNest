namespace ProjectNest.Application.Projects;

public interface IProjectLifecycleTimelineService
{
    Task<ProjectLifecycleTimelineQueryResult> GetAsync(
        Guid projectId,
        Guid userId,
        bool canViewUnassignedProjects,
        CancellationToken cancellationToken);
}
