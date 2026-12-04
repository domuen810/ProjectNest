namespace ProjectNest.Application.Projects;

public interface IProjectLifecycleTimelineRepository
{
    Task<bool> HasActiveAssignmentAsync(
        Guid projectId,
        Guid userId,
        CancellationToken cancellationToken);

    Task<ProjectLifecycleTimelineSnapshot?> GetAsync(
        Guid projectId,
        CancellationToken cancellationToken);
}
