using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Application.Projects;

public sealed class ProjectLifecycleTimelineService(
    IProjectLifecycleTimelineRepository repository) : IProjectLifecycleTimelineService
{
    public async Task<ProjectLifecycleTimelineQueryResult> GetAsync(
        Guid projectId,
        Guid userId,
        bool canViewUnassignedProjects,
        CancellationToken cancellationToken)
    {
        if (!canViewUnassignedProjects &&
            !await repository.HasActiveAssignmentAsync(projectId, userId, cancellationToken))
        {
            return new(ProjectLifecycleTimelineQueryStatus.Forbidden, null);
        }

        var snapshot = await repository.GetAsync(projectId, cancellationToken);
        if (snapshot is null)
        {
            return new(ProjectLifecycleTimelineQueryStatus.NotFound, null);
        }

        return new(
            ProjectLifecycleTimelineQueryStatus.Success,
            new ProjectLifecycleTimelineView(
                snapshot.ProjectCreatedAt,
                snapshot.ResponsibleDesignerName,
                GetSurveyStatus(snapshot.SurveyWorkOrders),
                GetDesignStatus(snapshot.DrawingRevisions),
                GetProductionStatus(snapshot.ProductionOrders),
                snapshot.SurveyWorkOrders,
                snapshot.DrawingRevisions,
                snapshot.ProductionOrders));
    }

    private static ProjectLifecycleStageStatus GetSurveyStatus(
        IReadOnlyList<SurveyWorkOrderTimelineView> workOrders)
    {
        var activeStatuses = workOrders
            .Select(workOrder => ParseStatus<SurveyWorkOrderStatus>(workOrder.Status))
            .Where(status => status != SurveyWorkOrderStatus.Cancelled)
            .ToArray();

        if (activeStatuses.Length == 0)
        {
            return ProjectLifecycleStageStatus.NotStarted;
        }

        if (activeStatuses.Contains(SurveyWorkOrderStatus.InProgress) ||
            activeStatuses.Contains(SurveyWorkOrderStatus.Paused) ||
            activeStatuses.Contains(SurveyWorkOrderStatus.Completed) &&
            activeStatuses.Contains(SurveyWorkOrderStatus.Planned))
        {
            return ProjectLifecycleStageStatus.InProgress;
        }

        return activeStatuses.All(status => status == SurveyWorkOrderStatus.Completed)
            ? ProjectLifecycleStageStatus.Completed
            : ProjectLifecycleStageStatus.NotStarted;
    }

    private static ProjectLifecycleStageStatus GetDesignStatus(
        IReadOnlyList<DrawingRevisionTimelineView> revisions)
    {
        var stages = revisions
            .Select(revision => ParseStatus<DrawingStage>(revision.Stage))
            .ToArray();

        if (stages.Contains(DrawingStage.ProductionOrder))
        {
            return ProjectLifecycleStageStatus.Completed;
        }

        return revisions.Count > 0
            ? ProjectLifecycleStageStatus.InProgress
            : ProjectLifecycleStageStatus.NotStarted;
    }

    private static ProjectLifecycleStageStatus GetProductionStatus(
        IReadOnlyList<ProductionOrderTimelineView> orders)
    {
        var activeOrders = orders
            .Select(order => new
            {
                Order = order,
                Status = ParseStatus<ProductionOrderStatus>(order.Status)
            })
            .Where(item => item.Status != ProductionOrderStatus.Cancelled)
            .ToArray();
        return GetProductionStatus(
            activeOrders.Select(item => item.Status).ToArray(),
            activeOrders.SelectMany(item => item.Order.WorkshopProgress)
                .Select(progress => ParseStatus<ProductionStageStatus>(progress.Status)).ToArray())
            ?? ProjectLifecycleStageStatus.NotStarted;
    }

    public static ProjectLifecycleStageStatus? GetProductionStatus(
        IReadOnlyList<ProductionOrderStatus> activeOrderStatuses,
        IReadOnlyList<ProductionStageStatus> activeWorkshopStatuses)
    {
        if (activeWorkshopStatuses.Contains(ProductionStageStatus.Blocked))
        {
            return ProjectLifecycleStageStatus.Blocked;
        }

        if (activeOrderStatuses.Count == 0)
        {
            return null;
        }

        if (activeOrderStatuses.Contains(ProductionOrderStatus.InProduction) ||
            activeWorkshopStatuses.Contains(ProductionStageStatus.InProgress) ||
            activeOrderStatuses.Contains(ProductionOrderStatus.Planned) &&
            (activeWorkshopStatuses.Contains(ProductionStageStatus.Completed) ||
             activeOrderStatuses.Contains(ProductionOrderStatus.Completed)))
        {
            return ProjectLifecycleStageStatus.InProgress;
        }

        return activeOrderStatuses.All(status => status == ProductionOrderStatus.Completed)
            ? ProjectLifecycleStageStatus.Completed
            : ProjectLifecycleStageStatus.NotStarted;
    }

    private static TStatus ParseStatus<TStatus>(string value)
        where TStatus : struct, Enum =>
        Enum.TryParse<TStatus>(value, out var status) && Enum.IsDefined(status)
            ? status
            : throw new InvalidOperationException(
                $"The persisted timeline contains an unsupported {typeof(TStatus).Name} value '{value}'.");
}
