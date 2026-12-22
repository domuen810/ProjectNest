namespace ProjectNest.Domain.Production;

public sealed class ProductionDrawingAdoption
{
    public Guid Id { get; private set; }
    public Guid ProductionOrderId { get; private set; }
    public Guid PreviousRevisionId { get; private set; }
    public Guid AdoptedRevisionId { get; private set; }
    public Guid AdoptedByUserId { get; private set; }
    public DateTime AdoptedAt { get; private set; }

    private ProductionDrawingAdoption() { }

    internal ProductionDrawingAdoption(Guid productionOrderId, Guid previousRevisionId, Guid adoptedRevisionId,
        Guid adoptedByUserId, DateTime adoptedAt)
    {
        Id = Guid.NewGuid();
        ProductionOrderId = productionOrderId;
        PreviousRevisionId = previousRevisionId;
        AdoptedRevisionId = adoptedRevisionId;
        AdoptedByUserId = adoptedByUserId;
        AdoptedAt = adoptedAt;
    }
}
