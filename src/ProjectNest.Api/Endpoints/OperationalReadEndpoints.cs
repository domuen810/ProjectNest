using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class OperationalReadEndpoints
{
    public static void MapOperationalReadEndpoints(this WebApplication app)
    {
        var drawings = app.MapGroup("/api/drawings")
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);
        drawings.MapGet("", async (Guid? projectId, ProjectNestDbContext db, CancellationToken ct) =>
            await GetDrawingRows(db, projectId, ct))
            .WithName("GetDrawingRevisions")
            .WithSummary("List Project Drawing Revisions");
        drawings.MapGet("/{revisionId:guid}", async (Guid revisionId, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var row = (await GetDrawingRows(db, null, ct, revisionId)).SingleOrDefault();
            return row is null ? Results.NotFound() : Results.Ok(row);
        })
            .WithName("GetDrawingRevision")
            .WithSummary("Retrieve a Drawing Revision");
        drawings.MapGet("/{revisionId:guid}/files/{fileId:guid}/download", async (
            Guid revisionId, Guid fileId, ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            var file = await db.DrawingRevisionFiles.AsNoTracking()
                .Where(association => association.DrawingRevisionId == revisionId && association.StoredFileId == fileId)
                .Select(association => association.StoredFile)
                .SingleOrDefaultAsync(ct);
            if (file is null) return Results.NotFound();
            var content = await storage.OpenReadAsync(file.StorageKey, ct);
            return Results.File(content, file.ContentType, file.OriginalFileName, enableRangeProcessing: true);
        })
            .WithName("DownloadDrawingRevisionFile")
            .WithSummary("Download a file associated with a Drawing Revision");
        drawings.MapGet("/{revisionId:guid}/files/{fileId:guid}/preview", async (
            Guid revisionId, Guid fileId, ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            var file = await db.DrawingRevisionFiles.AsNoTracking()
                .Where(association => association.DrawingRevisionId == revisionId && association.StoredFileId == fileId)
                .Select(association => association.StoredFile)
                .SingleOrDefaultAsync(ct);
            if (file is null) return Results.NotFound();
            var content = await storage.OpenReadAsync(file.StorageKey, ct);
            return Results.File(content, file.ContentType, enableRangeProcessing: true);
        })
            .WithName("PreviewDrawingRevisionFile")
            .WithSummary("Preview a file associated with a Drawing Revision");

        var production = app.MapGroup("/api/production/orders")
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);
        production.MapGet("", async (Guid? projectId, ProjectNestDbContext db, CancellationToken ct) =>
            await GetProductionOrders(db, null, projectId, ct))
            .WithName("GetProductionOrders")
            .WithSummary("List Production Orders");
        production.MapGet("/{orderId:guid}", async (Guid orderId, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var row = (await GetProductionOrders(db, orderId, null, ct)).SingleOrDefault();
            return row is null ? Results.NotFound() : Results.Ok(row);
        })
            .WithName("GetProductionOrder")
            .WithSummary("Retrieve a Production Order");
    }

    internal static async Task<List<DrawingRevisionReadModel>> GetDrawingRows(
        ProjectNestDbContext db, Guid? projectId, CancellationToken ct, Guid? revisionId = null)
    {
        var revisions = await db.DrawingRevisions.AsNoTracking()
            .Where(item => !projectId.HasValue || item.ProjectId == projectId.Value)
            .Where(item => !revisionId.HasValue || item.Id == revisionId.Value)
            .OrderBy(item => item.ProjectId).ThenBy(item => item.DrawingStage).ThenBy(item => item.CreatedAt)
            .Include(item => item.FileAssociations).ThenInclude(file => file.StoredFile)
            .ToListAsync(ct);
        if (revisions.Count == 0) return [];

        var projectIds = revisions.Select(item => item.ProjectId).Distinct().ToArray();
        var projects = await db.Projects.AsNoTracking().Where(item => projectIds.Contains(item.Id))
            .Select(item => new { item.Id, item.ProjectNumber, item.BrandNameSnapshot, item.MallNameSnapshot })
            .ToDictionaryAsync(item => item.Id, ct);

        var authors = revisions.Select(r => r.CreatedByUserId).Distinct().ToArray();
        var names = await db.ProjectUsers.Where(u => authors.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.Name, ct);
        return revisions.Select(item =>
        {
            var project = projects[item.ProjectId];
            return new DrawingRevisionReadModel(
                item.Id, item.ProjectId, project.ProjectNumber, project.BrandNameSnapshot, project.MallNameSnapshot,
                item.DrawingStage.ToString(), item.RevisionNumber, item.ChangeScope.ToString(),
                item.ChangeReason.ToString(), item.ChangeSummary, item.FeedbackOrChangeRequest,
                item.AffectedPagesOrAreas, item.IsCurrent, item.CreatedByUserId, names[item.CreatedByUserId], item.CreatedAt,
                item.FileAssociations.Select(file => new DrawingFileReadModel(
                    file.StoredFileId, file.StoredFile.OriginalFileName, file.StoredFile.ContentType,
                    file.StoredFile.FileSize, file.FileRole.ToString())).ToArray());
        }).ToList();
    }

    private static async Task<List<ProductionOrderReadModel>> GetProductionOrders(
        ProjectNestDbContext db, Guid? orderId, Guid? projectId, CancellationToken ct)
    {
        var orders = await db.ProductionOrders.AsNoTracking()
            .Where(item => (!orderId.HasValue || item.Id == orderId.Value) && (!projectId.HasValue || item.ProjectId == projectId.Value))
            .OrderByDescending(item => item.CreatedAt)
            .ToListAsync(ct);
        if (orders.Count == 0) return [];

        var projectIds = orders.Select(item => item.ProjectId).Distinct().ToArray();
        var projectMap = await db.Projects.AsNoTracking().Where(item => projectIds.Contains(item.Id))
            .Select(item => new { item.Id, item.ProjectNumber, item.BrandNameSnapshot, item.MallNameSnapshot })
            .ToDictionaryAsync(item => item.Id, ct);
        var revisionIds = orders.SelectMany(item => new[] { item.InitialDrawingRevisionId, item.CurrentDrawingRevisionId }).Distinct().ToArray();
        var revisionMap = await db.DrawingRevisions.AsNoTracking().Where(item => revisionIds.Contains(item.Id))
            .Select(item => new { item.Id, item.RevisionNumber, Stage = item.DrawingStage.ToString() })
            .ToDictionaryAsync(item => item.Id, ct);
        var orderIds = orders.Select(item => item.Id).ToArray();
        var workshops = await (
            from progress in db.ProductionStageProgresses.AsNoTracking()
            join workshop in db.Workshops.AsNoTracking() on progress.WorkshopId equals workshop.Id
            where orderIds.Contains(progress.ProductionOrderId)
            orderby workshop.Name
            select new WorkshopProgressReadModel(
                progress.Id, progress.ProductionOrderId, workshop.Name, progress.Status.ToString(), Array.Empty<ReworkReadModel>(), Array.Empty<ProgressChange>()))
            .ToListAsync(ct);
        var progressIds = workshops.Select(item => item.ProgressId).ToArray();
        var reworks = await db.ReworkRecords.AsNoTracking()
            .Where(item => progressIds.Contains(item.ProductionStageProgressId))
            .OrderByDescending(item => item.RecordedAt)
            .Select(item => new ReworkReadModel(item.ProductionStageProgressId, item.ReasonType.ToString(), item.Note, item.RecordedByUserId, item.RecordedAt))
            .ToListAsync(ct);

        var changes = await (
            from change in db.ProductionProgressHistories.AsNoTracking()
            join user in db.ProjectUsers on change.ChangedByUserId equals user.Id
            where progressIds.Contains(change.ProductionStageProgressId)
            orderby change.ChangedAt descending
            select new ProgressChange(change.ProductionStageProgressId, change.PreviousStatus.ToString(),
                change.NewStatus.ToString(), change.ChangedAt, user.Name)).ToListAsync(ct);
        var actorIds = orders.SelectMany(o => new[] { o.CreatedByUserId, o.UpdatedByUserId }).Distinct().ToArray();
        var actors = await db.ProjectUsers.Where(u => actorIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.Name, ct);
        return orders.Select(order =>
        {
            var project = projectMap[order.ProjectId];
            var initial = revisionMap[order.InitialDrawingRevisionId];
            var current = revisionMap[order.CurrentDrawingRevisionId];
            return new ProductionOrderReadModel(
                order.Id, order.ProjectId, project.ProjectNumber, project.BrandNameSnapshot, project.MallNameSnapshot,
                order.OrderNumber, order.Scope, order.Status.ToString(),
                initial.RevisionNumber, initial.Stage, current.RevisionNumber, current.Stage,
                order.InitialDrawingRevisionId, order.CurrentDrawingRevisionId,
                actors[order.CreatedByUserId], actors[order.UpdatedByUserId], order.CreatedAt, order.UpdatedAt,
                workshops.Where(item => item.ProductionOrderId == order.Id)
                    .Select(item => item with { History = changes.Where(c => c.ProgressId == item.ProgressId).ToArray(), ReworkHistory = reworks.Where(rework => rework.ProgressId == item.ProgressId).ToArray() })
                    .ToArray());
        }).ToList();
    }
}

public sealed record DrawingFileReadModel(Guid Id, string FileName, string ContentType, long FileSize, string Role);
public sealed record DrawingRevisionReadModel(
    Guid Id, Guid ProjectId, string ProjectNumber, string BrandName, string MallName,
    string Stage, string RevisionNumber, string ChangeScope, string ChangeReason,
    string? ChangeSummary, string? FeedbackOrChangeRequest, string? AffectedPagesOrAreas,
    bool IsCurrent, Guid CreatedByUserId, string CreatedByName, DateTime CreatedAt, IReadOnlyList<DrawingFileReadModel> Files);
public sealed record ReworkReadModel(Guid ProgressId, string Reason, string? Note, Guid RecordedByUserId, DateTime RecordedAt);
public sealed record ProgressChange(Guid ProgressId, string PreviousStatus, string NewStatus, DateTime ChangedAt, string ChangedBy);
public sealed record WorkshopProgressReadModel(Guid ProgressId, Guid ProductionOrderId, string WorkshopName, string Status, IReadOnlyList<ReworkReadModel> ReworkHistory, IReadOnlyList<ProgressChange> History);
public sealed record ProductionOrderReadModel(
    Guid Id, Guid ProjectId, string ProjectNumber, string BrandName, string MallName,
    string OrderNumber, string Scope, string Status,
    string InitialDrawingRevisionNumber, string InitialDrawingStage,
    string CurrentDrawingRevisionNumber, string CurrentDrawingStage,
    Guid InitialDrawingRevisionId, Guid CurrentDrawingRevisionId, string CreatedByName, string UpdatedByName,
    DateTime CreatedAt, DateTime UpdatedAt, IReadOnlyList<WorkshopProgressReadModel> Workshops);
