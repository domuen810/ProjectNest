using System.Text.Json.Serialization;

namespace ProjectNest.Application.Projects;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum ProjectLifecycleStageStatus
{
    NotStarted,
    InProgress,
    Completed,
    Blocked
}

public sealed record StoredFileTimelineView(
    Guid Id,
    string OriginalFileName,
    string ContentType,
    long FileSize,
    DateTime UploadedAt);

public sealed record SurveyPersonnelTimelineView(string Name, string Phone);

public sealed record SurveyVisitFileTimelineView(
    string Category,
    StoredFileTimelineView File);

public sealed record SurveyVisitTimelineView(
    Guid Id,
    string Status,
    DateOnly PlannedDate,
    DateOnly? ActualVisitDate,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    string? Findings,
    string? NoResultReason,
    string? Notes,
    DateTime? ConfirmedAt,
    string? ConfirmedByDesignerName,
    IReadOnlyList<SurveyPersonnelTimelineView> Personnel,
    IReadOnlyList<SurveyVisitFileTimelineView> Files,
    StoredFileTimelineView? VisitReportFile,
    string SurveyType);

public sealed record SurveyWorkOrderTimelineView(
    Guid Id,
    int SurveyNumber,
    string SurveyType,
    string Status,
    DateOnly? PlannedSurveyDate,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    string? CreatedByName,
    string? Notes,
    StoredFileTimelineView? FinalSurveyReportFile,
    IReadOnlyList<SurveyVisitTimelineView> Visits);

public sealed record DrawingRevisionFileTimelineView(
    string FileRole,
    StoredFileTimelineView File);

public sealed record DrawingRevisionTimelineView(
    Guid Id,
    string Stage,
    string RevisionNumber,
    bool IsCurrent,
    DateTime CreatedAt,
    string ChangeScope,
    string ChangeReason,
    string? ChangeSummary,
    string? FeedbackOrChangeRequest,
    string? AffectedPagesOrAreas,
    IReadOnlyList<DrawingRevisionFileTimelineView> Files);

public sealed record ProductionWorkshopProgressTimelineView(
    string WorkshopName,
    string Status,
    DateTime? LastChangedAt,
    string? LastChangedByName);

public sealed record ProductionOrderTimelineView(
    Guid Id,
    string OrderNumber,
    string Scope,
    string Status,
    DateTime CreatedAt,
    DateTime UpdatedAt,
    string? CurrentDrawingRevisionNumber,
    IReadOnlyList<ProductionWorkshopProgressTimelineView> WorkshopProgress);

public sealed record ProjectLifecycleTimelineSnapshot(
    DateTime ProjectCreatedAt,
    string? ResponsibleDesignerName,
    IReadOnlyList<SurveyWorkOrderTimelineView> SurveyWorkOrders,
    IReadOnlyList<DrawingRevisionTimelineView> DrawingRevisions,
    IReadOnlyList<ProductionOrderTimelineView> ProductionOrders);

public sealed record ProjectLifecycleTimelineView(
    DateTime ProjectCreatedAt,
    string? ResponsibleDesignerName,
    ProjectLifecycleStageStatus SurveyStatus,
    ProjectLifecycleStageStatus DesignStatus,
    ProjectLifecycleStageStatus ProductionStatus,
    IReadOnlyList<SurveyWorkOrderTimelineView> SurveyWorkOrders,
    IReadOnlyList<DrawingRevisionTimelineView> DrawingRevisions,
    IReadOnlyList<ProductionOrderTimelineView> ProductionOrders);

public enum ProjectLifecycleTimelineQueryStatus
{
    Success,
    Forbidden,
    NotFound
}

public sealed record ProjectLifecycleTimelineQueryResult(
    ProjectLifecycleTimelineQueryStatus Status,
    ProjectLifecycleTimelineView? Timeline);
