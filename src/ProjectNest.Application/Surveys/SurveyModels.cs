using ProjectNest.Application.Projects;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Application.Surveys;

public sealed record SurveyProjectOption(
    Guid Id,
    string ProjectNumber,
    string BrandNameSnapshot,
    string MallNameSnapshot,
    Guid? ResponsibleDesignerId,
    DateOnly OpeningDate,
    decimal? InitialArea,
    decimal? MeasuredArea,
    string? Floor,
    string? ShopNumber,
    string? MallContactName,
    string? MallContactPosition,
    string? MallContactPhone,
    string? MallContactEmail,
    string MallCity,
    string MallAddress,
    bool HasUnfinishedWorkOrder)
{
    public bool HasNonCancelledWorkOrder { get; init; }
    public string? ResponsibleDesignerName { get; init; }
    public bool CanManageSurveys { get; init; }
}

public sealed record SurveyWorkspaceRecord(
    Guid ProjectId,
    string ProjectNumber,
    string BrandNameSnapshot,
    string MallNameSnapshot,
    SurveyWorkOrderTimelineView WorkOrder);

public sealed record SurveyWorkspaceView(
    IReadOnlyList<SurveyProjectOption> Projects,
    IReadOnlyList<SurveyWorkspaceRecord> WorkOrders)
{
    public IReadOnlyList<string> PersonnelNames { get; init; } = [];
    public bool CanOverrideResponsibleDesigner { get; init; }
    public bool CanDeleteWorkOrders { get; init; }
}

public sealed record SurveyWorkspaceFilter(
    Guid? ProjectId,
    string? SurveyType,
    string? Status,
    string? Search);

public sealed record SurveyFileAssociation(Guid ProjectId, StoredFile File);

public sealed record SurveyFileDownload(
    string OriginalFileName,
    string ContentType,
    Stream Content);

public enum SurveyVisitFileSection
{
    SurveyPack,
    VisitResults
}

public sealed record SurveyPersonnelInput(string Name, string Phone);

public sealed record UpdateSurveyFirstVisitCommand(
    Guid VisitId,
    DateOnly PlannedDate,
    IReadOnlyList<SurveyPersonnelInput> Personnel);

public sealed record UpdateSurveyVisitCommand(
    DateOnly PlannedDate,
    DateOnly? ActualVisitDate,
    IReadOnlyList<SurveyPersonnelInput> Personnel,
    string? Findings,
    string? Notes);

public sealed record SurveyUploadedFile(
    string OriginalFileName,
    string ContentType,
    string FileExtension,
    long FileSize,
    Stream Content);

public sealed class SurveyValidationException(
    IReadOnlyDictionary<string, string[]> errors) : Exception("Survey validation failed.")
{
    public IReadOnlyDictionary<string, string[]> Errors { get; } = errors;

    public SurveyValidationException(string field, string message)
        : this(new Dictionary<string, string[]> { [field] = [message] })
    {
    }
}

public sealed class SurveyNotFoundException(string detail)
    : Exception(detail);

public sealed class SurveyForbiddenException(string detail)
    : Exception(detail);

public sealed class SurveyConflictException(string detail)
    : Exception(detail);
