namespace ProjectNest.Domain.Drawings;

// A project milestone, independent of the mall-signed stage.
public sealed class DesignApproval
{
    public Guid ProjectId { get; private set; }
    public Guid ApprovedByUserId { get; private set; }
    public DateTime ApprovedAt { get; private set; }
    public Guid DrawingRevisionId { get; private set; }

    private DesignApproval() { }

    public DesignApproval(DrawingRevision initialDesign, Guid userId)
    {
        if (initialDesign.DrawingStage != DrawingStage.InitialDesign || !initialDesign.IsCurrent)
            throw new ArgumentException("Select the current Initial Design revision.");
        ProjectId = initialDesign.ProjectId;
        DrawingRevisionId = initialDesign.Id;
        RecordApproval(userId);
    }

    public void RecordApproval(Guid userId)
    {
        if (userId == Guid.Empty) throw new ArgumentException("An approver is required.");
        ApprovedByUserId = userId;
        ApprovedAt = DateTime.UtcNow;
    }
}
