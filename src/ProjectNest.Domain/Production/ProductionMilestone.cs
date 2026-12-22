namespace ProjectNest.Domain.Production;

public enum ProductionMilestoneType { Preassembly, FirstQuality, FinalQuality, FinalApproval }
public enum ProductionMilestoneOutcome { Passed, Failed, Completed, Approved }

public sealed class ProductionMilestone
{
    public Guid Id { get; private set; }
    public Guid ProductionOrderId { get; private set; }
    public ProductionMilestoneType Type { get; private set; }
    public ProductionMilestoneOutcome Outcome { get; private set; }
    public Guid RecordedByUserId { get; private set; }
    public DateTime RecordedAt { get; private set; }
    public string? Note { get; private set; }

    private ProductionMilestone() { }

    public ProductionMilestone(Guid orderId, ProductionMilestoneType type, ProductionMilestoneOutcome outcome,
        Guid actorId, string? note = null)
    {
        if (orderId == Guid.Empty || actorId == Guid.Empty)
            throw new ArgumentException("The order and actor are required.");
        var validOutcome = type switch
        {
            ProductionMilestoneType.Preassembly => outcome is ProductionMilestoneOutcome.Passed or ProductionMilestoneOutcome.Failed,
            ProductionMilestoneType.FirstQuality or ProductionMilestoneType.FinalQuality => outcome == ProductionMilestoneOutcome.Completed,
            ProductionMilestoneType.FinalApproval => outcome == ProductionMilestoneOutcome.Approved,
            _ => false
        };
        if (!validOutcome) throw new ArgumentException("Select an outcome for this milestone.");

        Id = Guid.NewGuid();
        ProductionOrderId = orderId;
        Type = type;
        Outcome = outcome;
        RecordedByUserId = actorId;
        RecordedAt = DateTime.UtcNow;
        Note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
    }
}
