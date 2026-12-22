namespace ProjectNest.Domain.Production;

public enum ProductionWorkshopEventType
{
    ResponsibilityAssigned,
    CompletionConfirmed
}

public sealed class ProductionWorkshopEvent
{
    public Guid Id { get; private set; }
    public Guid ProductionStageProgressId { get; private set; }
    public ProductionWorkshopEventType Type { get; private set; }
    public Guid ActorId { get; private set; }
    public Guid? AssigneeId { get; private set; }
    public DateTime RecordedAt { get; private set; }

    private ProductionWorkshopEvent() { }

    internal ProductionWorkshopEvent(Guid progressId, ProductionWorkshopEventType type, Guid actorId, DateTime recordedAt,
        Guid? assigneeId = null)
    {
        Id = Guid.NewGuid();
        ProductionStageProgressId = progressId;
        Type = type;
        ActorId = actorId;
        AssigneeId = assigneeId;
        RecordedAt = recordedAt;
    }
}
