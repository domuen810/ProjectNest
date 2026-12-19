namespace ProjectNest.Domain.Projects;

public enum ProjectStage
{
    Engineering,
    Factory,
    QualityControl
}

public sealed class ProjectStageAssignment
{
    public Guid Id { get; private set; }
    public Guid ProjectId { get; private set; }
    public Guid UserId { get; private set; }
    public ProjectStage Stage { get; private set; }
    public Guid AssignedByUserId { get; private set; }
    public DateTime AssignedAt { get; private set; }
    public Guid? EndedByUserId { get; private set; }
    public DateTime? EndedAt { get; private set; }

    private ProjectStageAssignment() { }

    public ProjectStageAssignment(Guid projectId, Guid userId, ProjectStage stage, Guid assignedByUserId)
    {
        if (projectId == Guid.Empty || userId == Guid.Empty || assignedByUserId == Guid.Empty)
            throw new ArgumentException("Project, assignee and assigning user are required.");
        if (!Enum.IsDefined(stage)) throw new ArgumentException("Select a project stage.", nameof(stage));
        Id = Guid.NewGuid();
        ProjectId = projectId;
        UserId = userId;
        Stage = stage;
        AssignedByUserId = assignedByUserId;
        AssignedAt = DateTime.UtcNow;
    }

    public void End(Guid actor)
    {
        if (actor == Guid.Empty) throw new ArgumentException("An acting user is required.", nameof(actor));
        if (EndedAt != null) throw new InvalidOperationException("This assignment has already ended.");
        EndedAt = DateTime.UtcNow;
        EndedByUserId = actor;
    }
}
