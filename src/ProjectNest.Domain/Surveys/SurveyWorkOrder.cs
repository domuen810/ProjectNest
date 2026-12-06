using ProjectNest.Domain.Files;

namespace ProjectNest.Domain.Surveys;

public class SurveyWorkOrder
{
    private readonly List<SurveyVisit> visits = new();

    public Guid Id { get; private set; }
    public Guid ProjectId { get; private set; }
    public int SurveyNumber { get; private set; }
    public SurveyType SurveyType { get; private set; }
    public DateOnly? PlannedSurveyDate { get; private set; }
    public SurveyWorkOrderStatus Status { get; private set; }
    public SurveyWorkOrderStatus? StatusBeforePause { get; private set; }
    public string? Notes { get; private set; }
    public Guid? FinalSurveyReportFileId { get; private set; }
    public IReadOnlyList<SurveyVisit> Visits => visits.AsReadOnly();
    public Guid CreatedByUserId { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public Guid UpdatedByUserId { get; private set; }
    public DateTime UpdatedAt { get; private set; }
    public Guid Version { get; private set; }

    private SurveyWorkOrder()
    {
    }

    public SurveyWorkOrder(
        Guid projectId,
        int surveyNumber,
        SurveyType surveyType,
        DateOnly? plannedSurveyDate,
        Guid createdByUserId,
        string? notes = null)
    {
        RequireId(projectId, nameof(projectId));
        RequireId(createdByUserId, nameof(createdByUserId));
        if (surveyNumber < 1)
        {
            throw new ArgumentOutOfRangeException(
                nameof(surveyNumber),
                "A positive survey number is required.");
        }

        if (!Enum.IsDefined(surveyType))
        {
            throw new ArgumentException("A valid survey type is required.", nameof(surveyType));
        }
        if (plannedSurveyDate.HasValue)
        {
            RequirePlannedDate(plannedSurveyDate.Value);
        }

        Id = Guid.NewGuid();
        ProjectId = projectId;
        SurveyNumber = surveyNumber;
        SurveyType = surveyType;
        PlannedSurveyDate = plannedSurveyDate;
        Notes = OptionalText(notes);
        Status = SurveyWorkOrderStatus.Planned;
        CreatedByUserId = createdByUserId;
        UpdatedByUserId = createdByUserId;
        CreatedAt = DateTime.UtcNow;
        UpdatedAt = CreatedAt;
        Version = Guid.NewGuid();
    }

    public void AddVisit(SurveyVisit visit)
    {
        ArgumentNullException.ThrowIfNull(visit);
        RequireActive();
        if (visit.SurveyWorkOrderId != Id)
        {
            throw new ArgumentException("The visit belongs to a different survey work order.", nameof(visit));
        }
        if (visit.Personnel.Count == 0)
        {
            throw new ArgumentException(
                "A survey visit must include at least one survey person.",
                nameof(visit));
        }

        if (visits.Any(existing => existing.Id == visit.Id))
        {
            return;
        }

        if (visits.Any(existing =>
                existing.Status is SurveyVisitStatus.Planned or SurveyVisitStatus.InProgress))
        {
            throw new InvalidOperationException(
                "A new visit cannot be added until the current visit is completed or cancelled.");
        }

        if (!visits.Any(existing => existing.Status != SurveyVisitStatus.Cancelled) &&
            visit.SurveyType != SurveyType.InitialSurvey)
        {
            throw new InvalidOperationException("The first effective visit must be an Initial Survey.");
        }
        if (visit.SurveyType == SurveyType.InitialSurvey &&
            visits.Any(existing =>
                existing.SurveyType == SurveyType.InitialSurvey &&
                existing.Status != SurveyVisitStatus.Cancelled))
        {
            throw new InvalidOperationException("This work order already has an effective Initial Survey visit.");
        }

        visits.Add(visit);
    }

    public void AttachFinalSurveyReport(StoredFile file, Guid updatedByUserId)
    {
        ArgumentNullException.ThrowIfNull(file);
        RequireActive();
        Touch(updatedByUserId);
        FinalSurveyReportFileId = file.Id;
    }

    public void ChangePlannedSurveyDate(DateOnly? plannedSurveyDate, Guid updatedByUserId)
    {
        RequirePlanned();
        if (plannedSurveyDate.HasValue)
        {
            RequirePlannedDate(plannedSurveyDate.Value);
        }
        Touch(updatedByUserId);
        PlannedSurveyDate = plannedSurveyDate;
    }

    public void UpdateNotes(string? notes, Guid updatedByUserId)
    {
        RequirePlanned();
        Touch(updatedByUserId);
        Notes = OptionalText(notes);
    }

    public void Start(Guid updatedByUserId)
    {
        RequirePlanned();
        Touch(updatedByUserId);
        Status = SurveyWorkOrderStatus.InProgress;
    }

    public void Complete(Guid updatedByUserId)
    {
        RequireActive();
        if (visits.Count == 0 ||
            visits.Any(visit =>
                visit.Status is SurveyVisitStatus.Planned or SurveyVisitStatus.InProgress))
        {
            throw new InvalidOperationException(
                "A survey work order can be completed only after all visits are completed or cancelled.");
        }
        if (!FinalSurveyReportFileId.HasValue)
        {
            throw new InvalidOperationException("A final survey report is required before completing the work order.");
        }

        Touch(updatedByUserId);
        Status = SurveyWorkOrderStatus.Completed;
    }

    public void Cancel(Guid updatedByUserId)
    {
        RequireNotTerminal();
        Touch(updatedByUserId);
        foreach (var visit in visits.Where(visit =>
                     visit.Status is SurveyVisitStatus.Planned or SurveyVisitStatus.InProgress))
        {
            visit.Cancel();
        }
        Status = SurveyWorkOrderStatus.Cancelled;
        StatusBeforePause = null;
    }

    public void Pause(Guid updatedByUserId)
    {
        RequireActive();
        Touch(updatedByUserId);
        StatusBeforePause = Status;
        Status = SurveyWorkOrderStatus.Paused;
    }

    public void Resume(Guid updatedByUserId)
    {
        if (Status != SurveyWorkOrderStatus.Paused ||
            StatusBeforePause is not (SurveyWorkOrderStatus.Planned or SurveyWorkOrderStatus.InProgress))
        {
            throw new InvalidOperationException("Only a paused survey work order with a previous status can be resumed.");
        }

        Touch(updatedByUserId);
        Status = StatusBeforePause.Value;
        StatusBeforePause = null;
    }

    public void RequireActive()
    {
        if (Status is not (SurveyWorkOrderStatus.Planned or SurveyWorkOrderStatus.InProgress))
        {
            throw new InvalidOperationException("A paused or ended survey work order must not be changed.");
        }
    }

    public void RecordVisitChange(Guid updatedByUserId) => Touch(updatedByUserId);

    private void RequirePlanned()
    {
        if (Status != SurveyWorkOrderStatus.Planned)
        {
            throw new InvalidOperationException("Only a planned survey work order can be changed or started.");
        }
    }

    private void RequireNotTerminal()
    {
        if (Status is SurveyWorkOrderStatus.Completed or SurveyWorkOrderStatus.Cancelled)
        {
            throw new InvalidOperationException("A completed or cancelled survey work order cannot be changed.");
        }
    }

    private void Touch(Guid updatedByUserId)
    {
        RequireId(updatedByUserId, nameof(updatedByUserId));
        UpdatedByUserId = updatedByUserId;
        UpdatedAt = DateTime.UtcNow;
        Version = Guid.NewGuid();
    }

    private static void RequireId(Guid value, string parameterName)
    {
        if (value == Guid.Empty)
        {
            throw new ArgumentException("A non-empty identifier is required.", parameterName);
        }
    }

    private static void RequirePlannedDate(DateOnly plannedSurveyDate)
    {
        if (plannedSurveyDate == default)
        {
            throw new ArgumentException("Planned survey date is required.", nameof(plannedSurveyDate));
        }
    }

    private static string? OptionalText(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
