namespace ProjectNest.Domain.Production;

public class ProductionStageProgress
{
    private readonly List<ProductionProgressHistory> statusHistory = new();
    private readonly List<ReworkRecord> reworkHistory = new();

    public Guid Id { get; private set; }
    public Guid ProductionOrderId { get; private set; }
    public Guid WorkshopId { get; private set; }
    public ProductionStageStatus Status { get; private set; }
    public Guid? ResponsibleUserId { get; private set; }
    public DateTime? ConfirmedAt { get; private set; }
    public DateTime? ActualStartedAt { get; private set; }
    public DateOnly? ExpectedCompletionDate { get; private set; }
    public string? Notes { get; private set; }
    public IReadOnlyList<ProductionProgressHistory> StatusHistory => statusHistory.AsReadOnly();
    public IReadOnlyList<ReworkRecord> ReworkHistory => reworkHistory.AsReadOnly();

    public ProductionStageProgress(Guid productionOrderId, Guid workshopId)
    {
        RequireId(productionOrderId, nameof(productionOrderId));
        RequireId(workshopId, nameof(workshopId));
        Id = Guid.NewGuid();
        ProductionOrderId = productionOrderId;
        WorkshopId = workshopId;
        Status = ProductionStageStatus.NotStarted;
    }

    public ProductionWorkshopEvent AssignResponsibility(Guid assigneeId, Guid assignedByUserId)
    {
        RequireId(assigneeId, nameof(assigneeId));
        RequireId(assignedByUserId, nameof(assignedByUserId));
        if (ResponsibleUserId == assigneeId)
            throw new InvalidOperationException("This workshop is already assigned to that user.");

        ResponsibleUserId = assigneeId;
        return new ProductionWorkshopEvent(Id, ProductionWorkshopEventType.ResponsibilityAssigned, assignedByUserId,
            DateTime.UtcNow, assigneeId);
    }

    public void Start(Guid changedByUserId, string? notes = null)
    {
        RequireStatus(ProductionStageStatus.NotStarted);
        ChangeStatus(ProductionStageStatus.InProgress, changedByUserId, notes);
    }

    public void UpdateSchedule(DateTime? actualStartedAt, DateOnly? expectedCompletionDate)
    {
        if (Status is ProductionStageStatus.NotApplicable or ProductionStageStatus.Completed)
            throw new InvalidOperationException("The schedule is read-only for this workshop.");
        if (actualStartedAt.HasValue)
        {
            if (Status == ProductionStageStatus.NotStarted)
                throw new InvalidOperationException("Start the workshop before correcting its actual start time.");
            if (actualStartedAt.Value.Kind != DateTimeKind.Utc || actualStartedAt.Value > DateTime.UtcNow)
                throw new InvalidOperationException("Enter an actual start time that is not in the future.");
            ActualStartedAt = actualStartedAt;
        }
        ExpectedCompletionDate = expectedCompletionDate;
    }

    public void Complete(Guid changedByUserId, string? notes = null)
    {
        RequireStatus(ProductionStageStatus.InProgress);
        ChangeStatus(ProductionStageStatus.Completed, changedByUserId, notes);
    }

    public void CompletePacking(Guid changedByUserId)
    {
        if (Status is ProductionStageStatus.Completed or ProductionStageStatus.NotApplicable)
            throw new InvalidOperationException("Packing & Shipping is already accounted for.");

        ChangeStatus(ProductionStageStatus.Completed, changedByUserId);
    }

    public void Block(Guid changedByUserId, string? notes = null)
    {
        RequireStatus(ProductionStageStatus.InProgress);
        ChangeStatus(ProductionStageStatus.Blocked, changedByUserId, notes);
    }

    public void ResumeFromBlocked(Guid changedByUserId, string? notes = null)
    {
        RequireStatus(ProductionStageStatus.Blocked);
        ChangeStatus(ProductionStageStatus.InProgress, changedByUserId, notes);
    }

    public void MarkNotApplicable(Guid actorId, string? notes = null)
    {
        RequireStatus(ProductionStageStatus.NotStarted);
        ChangeStatus(ProductionStageStatus.NotApplicable, actorId, notes);
    }

    public void MarkApplicable(Guid actorId, string? notes = null)
    {
        RequireStatus(ProductionStageStatus.NotApplicable);
        ChangeStatus(ProductionStageStatus.NotStarted, actorId, notes);
    }

    public ReworkRecord RecordRework(ReworkReasonType reasonType, Guid recordedByUserId, string? note = null)
    {
        if (Status is ProductionStageStatus.NotStarted or ProductionStageStatus.NotApplicable)
        {
            throw new InvalidOperationException("Workshop work must have started before recording rework.");
        }

        var record = new ReworkRecord(Id, reasonType, recordedByUserId, note);
        // Rework reopens completed workshop work and appends to, rather than replaces, its history.
        reworkHistory.Add(record);
        ChangeStatus(ProductionStageStatus.InProgress, recordedByUserId);
        return record;
    }

    private void ChangeStatus(ProductionStageStatus newStatus, Guid changedByUserId, string? notes = null)
    {
        if (Status == newStatus) return;

        RequireId(changedByUserId, nameof(changedByUserId));
        var changedAt = DateTime.UtcNow;
        if (notes is not null) Notes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        statusHistory.Add(new ProductionProgressHistory(Id, Status, newStatus, changedAt, changedByUserId, Notes));
        if (Status == ProductionStageStatus.NotStarted && newStatus == ProductionStageStatus.InProgress)
            ActualStartedAt = changedAt;
        Status = newStatus;
        if (newStatus != ProductionStageStatus.Completed) ConfirmedAt = null;
    }

    private void RequireStatus(ProductionStageStatus status)
    {
        if (Status != status)
        {
            throw new InvalidOperationException($"This transition requires a {status} production stage.");
        }
    }

    private static void RequireId(Guid value, string parameterName)
    {
        if (value == Guid.Empty)
        {
            throw new ArgumentException("A non-empty identifier is required.", parameterName);
        }
    }
}
