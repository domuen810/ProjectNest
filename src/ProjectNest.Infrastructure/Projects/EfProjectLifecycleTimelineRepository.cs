using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Files;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Projects;

public sealed class EfProjectLifecycleTimelineRepository(
    ProjectNestDbContext dbContext) : IProjectLifecycleTimelineRepository
{
    public Task<bool> HasActiveAssignmentAsync(
        Guid projectId,
        Guid userId,
        CancellationToken cancellationToken) =>
        dbContext.ProjectAssignments
            .AsNoTracking()
            .AnyAsync(
                assignment =>
                    assignment.ProjectId == projectId &&
                    assignment.DesignerUserId == userId &&
                    assignment.EndedAt == null,
                cancellationToken);

    public async Task<ProjectLifecycleTimelineSnapshot?> GetAsync(
        Guid projectId,
        CancellationToken cancellationToken)
    {
        var project = await dbContext.Projects
            .AsNoTracking()
            .Where(candidate => candidate.Id == projectId)
            .Select(candidate => new
            {
                candidate.CreatedAt,
                candidate.ResponsibleDesignerId
            })
            .SingleOrDefaultAsync(cancellationToken);

        if (project is null)
        {
            return null;
        }

        var surveyWorkOrders = await dbContext.SurveyWorkOrders
            .AsNoTracking()
            .Where(workOrder => workOrder.ProjectId == projectId)
            .Include(workOrder => workOrder.Visits)
                .ThenInclude(visit => visit.Files)
                    .ThenInclude(file => file.StoredFile)
            .ToListAsync(cancellationToken);

        var referencedSurveyFileIds = surveyWorkOrders
            .SelectMany(workOrder =>
                workOrder.Visits.SelectMany(visit =>
                    visit.Files.Select(file => file.StoredFileId)
                        .Concat(visit.VisitReportFileId is { } visitReportId
                            ? new[] { visitReportId }
                            : Array.Empty<Guid>()))
                    .Concat(workOrder.FinalSurveyReportFileId is { } finalReportId
                        ? new[] { finalReportId }
                        : Array.Empty<Guid>()))
            .Distinct()
            .ToArray();

        var surveyFiles = referencedSurveyFileIds.Length == 0
            ? new Dictionary<Guid, Domain.Files.StoredFile>()
            : await dbContext.StoredFiles
                .AsNoTracking()
                .Where(file => referencedSurveyFileIds.Contains(file.Id))
                .ToDictionaryAsync(file => file.Id, cancellationToken);

        var drawingRevisions = await dbContext.DrawingRevisions
            .AsNoTracking()
            .Where(revision => revision.ProjectId == projectId)
            .Include(revision => revision.FileAssociations)
                .ThenInclude(file => file.StoredFile)
            .OrderBy(revision => revision.DrawingStage)
            .ThenBy(revision => revision.CreatedAt)
            .ToListAsync(cancellationToken);

        var productionOrders = await dbContext.ProductionOrders
            .AsNoTracking()
            .Where(order => order.ProjectId == projectId)
            .OrderBy(order => order.CreatedAt)
            .ToListAsync(cancellationToken);
        var productionOrderIds = productionOrders.Select(order => order.Id).ToArray();

        var productionProgress = productionOrderIds.Length == 0
            ? new List<Domain.Production.ProductionStageProgress>()
            : await dbContext.ProductionStageProgresses
                .AsNoTracking()
                .Where(progress => productionOrderIds.Contains(progress.ProductionOrderId))
                .Include(progress => progress.StatusHistory)
                .ToListAsync(cancellationToken);

        var workshopIds = productionProgress
            .Select(progress => progress.WorkshopId)
            .Distinct()
            .ToArray();
        var workshopNames = workshopIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await dbContext.Workshops
                .AsNoTracking()
                .Where(workshop => workshopIds.Contains(workshop.Id))
                .ToDictionaryAsync(workshop => workshop.Id, workshop => workshop.Name, cancellationToken);

        var currentDrawingIds = productionOrders
            .Select(order => order.CurrentDrawingRevisionId)
            .Distinct()
            .ToArray();
        var currentDrawingNumbers = currentDrawingIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await dbContext.DrawingRevisions
                .AsNoTracking()
                .Where(revision =>
                    revision.ProjectId == projectId &&
                    currentDrawingIds.Contains(revision.Id))
                .ToDictionaryAsync(
                    revision => revision.Id,
                    revision => revision.RevisionNumber,
                    cancellationToken);

        var recentHistory = productionProgress
            .Select(progress => new
            {
                progress.Id,
                History = progress.StatusHistory
                    .OrderByDescending(entry => entry.ChangedAt)
                    .FirstOrDefault()
            })
            .Where(entry => entry.History is not null)
            .ToDictionary(entry => entry.Id, entry => entry.History!);
        var personIds = recentHistory.Values
            .Select(history => history.ChangedByUserId)
            .Concat(surveyWorkOrders
                .SelectMany(workOrder => workOrder.Visits)
                .Where(visit => visit.ConfirmedByDesignerUserId.HasValue)
                .Select(visit => visit.ConfirmedByDesignerUserId!.Value))
                .Concat(surveyWorkOrders.Select(workOrder => workOrder.CreatedByUserId))
            .Append(project.ResponsibleDesignerId.GetValueOrDefault())
            .Where(id => id != Guid.Empty)
            .Distinct()
            .ToArray();
        var personNames = personIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await dbContext.ProjectUsers
                .AsNoTracking()
                .Where(user => personIds.Contains(user.Id))
                .ToDictionaryAsync(user => user.Id, user => user.Name, cancellationToken);

        StoredFileTimelineView? MapFile(Guid? fileId) =>
            fileId.HasValue && surveyFiles.TryGetValue(fileId.Value, out var file)
                ? MapStoredFile(file)
                : null;

        var surveyViews = surveyWorkOrders
            .Select(workOrder => new SurveyWorkOrderTimelineView(
                workOrder.Id,
                workOrder.SurveyNumber,
                (workOrder.Visits.OrderBy(visit => visit.CreatedAt).ThenBy(visit => visit.Id)
                    .LastOrDefault()?.SurveyType ?? workOrder.SurveyType).ToString(),
                workOrder.Status.ToString(),
                workOrder.PlannedSurveyDate,
                workOrder.CreatedAt,
                workOrder.UpdatedAt,
                personNames.TryGetValue(workOrder.CreatedByUserId, out var creatorName)
                    ? creatorName
                    : null,
                workOrder.Notes,
                MapFile(workOrder.FinalSurveyReportFileId),
                workOrder.Visits
                    .OrderBy(visit => visit.CreatedAt)
                    .ThenBy(visit => visit.Id)
                    .Select(visit => new SurveyVisitTimelineView(
                        visit.Id,
                        visit.Status.ToString(),
                        visit.PlannedDate,
                        visit.ActualVisitDate,
                        visit.CreatedAt,
                        visit.UpdatedAt,
                        visit.Findings,
                        visit.NoResultReason,
                        visit.Notes,
                        visit.ConfirmedAt,
                        visit.ConfirmedByDesignerUserId is { } confirmerId &&
                        personNames.TryGetValue(confirmerId, out var confirmerName)
                            ? confirmerName
                            : null,
                        visit.Personnel
                            .Select(person => new SurveyPersonnelTimelineView(
                                person.Name,
                                person.Phone))
                            .ToArray(),
                        visit.Files
                            .Select(file => new SurveyVisitFileTimelineView(
                                file.Category.ToString(),
                                MapStoredFile(file.StoredFile)))
                            .ToArray(),
                        MapFile(visit.VisitReportFileId),
                        visit.SurveyType.ToString()))
                    .ToArray()))
            .ToArray();

        var drawingViews = drawingRevisions
            .Select(revision => new DrawingRevisionTimelineView(
                revision.Id,
                revision.DrawingStage.ToString(),
                revision.RevisionNumber,
                revision.IsCurrent,
                revision.CreatedAt,
                revision.ChangeScope.ToString(),
                revision.ChangeReason.ToString(),
                revision.ChangeSummary,
                revision.FeedbackOrChangeRequest,
                revision.AffectedPagesOrAreas,
                revision.FileAssociations
                    .Select(file => new DrawingRevisionFileTimelineView(
                        file.FileRole.ToString(),
                        MapStoredFile(file.StoredFile)))
                    .ToArray()))
            .ToArray();

        var productionViews = productionOrders
            .Select(order => new ProductionOrderTimelineView(
                order.Id,
                order.OrderNumber,
                order.Scope,
                order.Status.ToString(),
                order.CreatedAt,
                order.UpdatedAt,
                currentDrawingNumbers.GetValueOrDefault(order.CurrentDrawingRevisionId),
                productionProgress
                    .Where(progress => progress.ProductionOrderId == order.Id)
                    .OrderBy(progress => workshopNames[progress.WorkshopId])
                    .Select(progress =>
                    {
                        recentHistory.TryGetValue(progress.Id, out var history);
                        return new ProductionWorkshopProgressTimelineView(
                            workshopNames[progress.WorkshopId],
                            progress.Status.ToString(),
                            history?.ChangedAt,
                            history is not null &&
                            personNames.TryGetValue(history.ChangedByUserId, out var changedByName)
                                ? changedByName
                                : null);
                    })
                    .ToArray()))
            .ToArray();

        return new ProjectLifecycleTimelineSnapshot(
            project.CreatedAt,
            project.ResponsibleDesignerId is { } designerId &&
            personNames.TryGetValue(designerId, out var designerName)
                ? designerName
                : null,
            surveyViews,
            drawingViews,
            productionViews);
    }

    private static StoredFileTimelineView MapStoredFile(StoredFile file) =>
        new(file.Id, file.OriginalFileName, file.ContentType, file.FileSize, file.UploadedAt!.Value);
}
