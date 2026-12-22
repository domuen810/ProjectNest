using ProjectNest.Domain.Files;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Application.Surveys;

public interface ISurveyRepository
{
    Task<IReadOnlyList<string>> GetPersonnelNamesAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<SurveyProjectOption>> GetProjectOptionsAsync(
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<SurveyWorkspaceRecord>> GetWorkOrdersAsync(
        Guid? projectId,
        SurveyType? surveyType,
        SurveyWorkOrderStatus? status,
        string? search,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken);

    Task<SurveyWorkspaceRecord?> GetWorkOrderViewAsync(
        Guid workOrderId,
        CancellationToken cancellationToken);

    Task<SurveyWorkOrder?> GetWorkOrderForUpdateAsync(
        Guid workOrderId,
        CancellationToken cancellationToken);

    Task<bool> HasNonCancelledWorkOrderAsync(
        Guid projectId,
        CancellationToken cancellationToken);

    Task StartDueVisitsAsync(DateOnly today, CancellationToken cancellationToken);

    Task<int> GetNextSurveyNumberAsync(
        Guid projectId,
        CancellationToken cancellationToken);

    Task<bool> ProjectExistsAsync(Guid projectId, CancellationToken cancellationToken);
    Task<bool> IsActiveUserAsync(Guid userId, CancellationToken cancellationToken);

    Task<bool> HasActiveProjectAssignmentAsync(
        Guid projectId,
        Guid userId,
        CancellationToken cancellationToken);

    Task<bool> IsResponsibleDesignerAsync(Guid projectId, Guid userId, CancellationToken cancellationToken);

    Task<string?> GetJobPositionCodeAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<SurveyFileAssociation>> GetFileAssociationsAsync(
        Guid storedFileId,
        CancellationToken cancellationToken);

    void Add(SurveyWorkOrder workOrder);
    void Add(StoredFile file);
    void Add(SurveyVisitFile file);
    void Remove(SurveyVisitFile file);
    void Add(SurveyVisit visit);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}
