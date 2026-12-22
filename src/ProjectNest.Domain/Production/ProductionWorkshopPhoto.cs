namespace ProjectNest.Domain.Production;

public sealed class ProductionWorkshopPhoto(Guid productionStageProgressId, Guid storedFileId, Guid? reworkRecordId = null)
{
    public Guid ProductionStageProgressId { get; private set; } = productionStageProgressId;
    public Guid StoredFileId { get; private set; } = storedFileId;
    public Guid? ReworkRecordId { get; private set; } = reworkRecordId;
}
