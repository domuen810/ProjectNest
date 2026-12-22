using ProjectNest.Domain.Surveys;

namespace ProjectNest.Application.Surveys;

public interface ISurveyService
{
    Task<SurveyWorkspaceView> GetWorkspaceAsync(
        SurveyWorkspaceFilter filter,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> GetWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> CreateWorkOrderAsync(
        Guid projectId,
        string surveyType,
        DateOnly? plannedSurveyDate,
        string? notes,
        DateOnly firstVisitPlannedDate,
        IReadOnlyList<SurveyPersonnelInput> firstVisitPersonnel,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task DeleteWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> UpdateWorkOrderAsync(
        Guid workOrderId,
        DateOnly? plannedSurveyDate,
        string? notes,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        UpdateSurveyFirstVisitCommand? firstVisit = null);

    Task<SurveyWorkspaceRecord> StartWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> PauseWorkOrderAsync(
        Guid workOrderId, Guid userId, bool canManageAllProjects, CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> ResumeWorkOrderAsync(
        Guid workOrderId, Guid userId, bool canManageAllProjects, CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> CompleteWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false);

    Task<SurveyWorkspaceRecord> CancelWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> CreateVisitAsync(
        Guid workOrderId,
        string surveyType,
        DateOnly plannedDate,
        IReadOnlyList<SurveyPersonnelInput> personnel,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> UpdateVisitAsync(
        Guid workOrderId,
        Guid visitId,
        UpdateSurveyVisitCommand command,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> CancelVisitAsync(
        Guid workOrderId,
        Guid visitId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> ConfirmVisitAsync(
        Guid workOrderId,
        Guid visitId,
        bool hasMeasurementResult,
        string? noResultReason,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false);

    Task<SurveyWorkspaceRecord> UploadVisitFileAsync(
        Guid workOrderId,
        Guid visitId,
        SurveyFileCategory category,
        SurveyUploadedFile file,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> UploadVisitReportAsync(
        Guid workOrderId,
        Guid visitId,
        SurveyUploadedFile file,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> UploadFinalReportAsync(
        Guid workOrderId,
        SurveyUploadedFile file,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false);

    Task<SurveyFileDownload> DownloadFileAsync(
        Guid storedFileId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord> DeleteFileAsync(
        Guid workOrderId,
        Guid? visitId,
        Guid storedFileId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false);

    Task<SurveyFileDownload> DownloadVisitSourceFilesAsync(
        Guid workOrderId,
        Guid visitId,
        string? category,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        IReadOnlyCollection<Guid>? fileIds = null,
        string? section = null);
}
