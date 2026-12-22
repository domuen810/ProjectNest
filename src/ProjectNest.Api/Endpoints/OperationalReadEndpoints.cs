using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;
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
            return Results.File(content, "application/octet-stream", file.OriginalFileName, enableRangeProcessing: true);
        })
            .WithName("DownloadDrawingRevisionFile")
            .WithSummary("Download a file associated with a Drawing Revision");
        drawings.MapGet("/{revisionId:guid}/files/{fileId:guid}/preview", async (
            Guid revisionId, Guid fileId, HttpContext http, ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            var file = await db.DrawingRevisionFiles.AsNoTracking()
                .Where(association => association.DrawingRevisionId == revisionId && association.StoredFileId == fileId)
                .Select(association => association.StoredFile)
                .SingleOrDefaultAsync(ct);
            if (file is null) return Results.NotFound();
            var contentType = file.FileExtension.ToLowerInvariant() switch
            {
                "pdf" => "application/pdf",
                "png" => "image/png",
                "jpg" or "jpeg" => "image/jpeg",
                "gif" => "image/gif",
                "webp" => "image/webp",
                _ => null
            };
            if (contentType is null) return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
            http.Response.Headers.XContentTypeOptions = "nosniff";
            http.Response.Headers.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
            var content = await storage.OpenReadAsync(file.StorageKey, ct);
            return Results.File(content, contentType, enableRangeProcessing: true);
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
        production.MapGet("/{orderId:guid}/workshops/{progressId:guid}/photos/{fileId:guid}/{mode}", async Task<IResult> (
            Guid orderId, Guid progressId, Guid fileId, string mode, HttpContext http,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            if (mode is not ("preview" or "download")) return Results.NotFound();
            var file = await (from photo in db.ProductionWorkshopPhotos.AsNoTracking()
                              join progress in db.ProductionStageProgresses on photo.ProductionStageProgressId equals progress.Id
                              join stored in db.StoredFiles on photo.StoredFileId equals stored.Id
                              where progress.ProductionOrderId == orderId && progress.Id == progressId && stored.Id == fileId
                              select stored).SingleOrDefaultAsync(ct);
            if (file is null) return Results.NotFound();
            http.Response.Headers.XContentTypeOptions = "nosniff";
            http.Response.Headers.ContentSecurityPolicy = "default-src 'none'; frame-ancestors 'none'";
            http.Response.Headers.CacheControl = "private, no-store";
            var content = await storage.OpenReadAsync(file.StorageKey, ct);
            return Results.File(content, file.ContentType, mode == "download" ? file.OriginalFileName : null,
                enableRangeProcessing: true);
        });
    }

    internal static async Task<List<DrawingRevisionReadModel>> GetDrawingRows(
        ProjectNestDbContext db, Guid? projectId, CancellationToken ct, Guid? revisionId = null)
    {
        var revisions = await db.DrawingRevisions.AsNoTracking()
            .Where(item => !projectId.HasValue || item.ProjectId == projectId.Value)
            .Where(item => !revisionId.HasValue || item.Id == revisionId.Value)
            .OrderBy(item => item.ProjectId).ThenBy(item => item.DrawingStage)
            .ThenByDescending(item => item.IsCurrent).ThenByDescending(item => item.CreatedAt).ThenBy(item => item.Id)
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
        var orderIds = orders.Select(item => item.Id).ToArray();
        List<ProductionDrawingAdoptionReadModel> adoptions = [];
        List<ProductionMilestoneReadModel> milestones = [];
        var includeDetails = orderId.HasValue || projectId.HasValue;
        if (includeDetails)
        {
            adoptions = await (
                from adoption in db.ProductionDrawingAdoptions.AsNoTracking()
                join previous in db.DrawingRevisions on adoption.PreviousRevisionId equals previous.Id
                join adopted in db.DrawingRevisions on adoption.AdoptedRevisionId equals adopted.Id
                join actor in db.ProjectUsers on adoption.AdoptedByUserId equals actor.Id
                where orderIds.Contains(adoption.ProductionOrderId)
                orderby adoption.AdoptedAt descending, adoption.Id
                select new ProductionDrawingAdoptionReadModel(adoption.Id, adoption.ProductionOrderId,
                    adoption.PreviousRevisionId, previous.RevisionNumber, adoption.AdoptedRevisionId,
                    adopted.RevisionNumber, actor.Name, adoption.AdoptedAt)).ToListAsync(ct);
            milestones = await (
                from milestone in db.ProductionMilestones.AsNoTracking()
                join actor in db.ProjectUsers on milestone.RecordedByUserId equals actor.Id
                where orderIds.Contains(milestone.ProductionOrderId)
                orderby milestone.RecordedAt descending, milestone.Id
                select new ProductionMilestoneReadModel(milestone.Id, milestone.ProductionOrderId,
                    milestone.Type.ToString(), milestone.Outcome.ToString(), actor.Name, milestone.RecordedAt, milestone.Note))
                .ToListAsync(ct);
        }

        var projectIds = orders.Select(item => item.ProjectId).Distinct().ToArray();
        var projectMap = await db.Projects.AsNoTracking().Where(item => projectIds.Contains(item.Id))
            .Select(item => new { item.Id, item.ProjectNumber, item.BrandNameSnapshot, item.MallNameSnapshot })
            .ToDictionaryAsync(item => item.Id, ct);
        var revisionIds = orders.SelectMany(item => new[] { item.InitialDrawingRevisionId, item.CurrentDrawingRevisionId }).Distinct().ToArray();
        var revisionMap = await db.DrawingRevisions.AsNoTracking().Where(item => revisionIds.Contains(item.Id))
            .Select(item => new { item.Id, item.RevisionNumber, Stage = item.DrawingStage.ToString() })
            .ToDictionaryAsync(item => item.Id, ct);
        var workshops = await (
            from progress in db.ProductionStageProgresses.AsNoTracking()
            join workshop in db.Workshops.AsNoTracking() on progress.WorkshopId equals workshop.Id
            join owner in db.ProjectUsers on progress.ResponsibleUserId equals owner.Id into owners
            from owner in owners.DefaultIfEmpty()
            where orderIds.Contains(progress.ProductionOrderId)
            orderby workshop.Name
            select new WorkshopProgressReadModel(
                progress.Id, progress.ProductionOrderId, workshop.Name, progress.Status.ToString(),
                Array.Empty<ReworkReadModel>(), Array.Empty<ProgressChange>(), progress.ResponsibleUserId,
                owner == null ? null : owner.Name, progress.Notes, progress.ConfirmedAt, Array.Empty<ProductionWorkshopEventReadModel>(),
                progress.ActualStartedAt, progress.ExpectedCompletionDate, Array.Empty<WorkshopPhotoReadModel>()))
            .ToListAsync(ct);
        var progressIds = workshops.Select(item => item.ProgressId).ToArray();
        var photos = includeDetails ? await (
            from photo in db.ProductionWorkshopPhotos.AsNoTracking()
            join file in db.StoredFiles on photo.StoredFileId equals file.Id
            where progressIds.Contains(photo.ProductionStageProgressId)
            orderby file.OriginalFileName, file.Id
            select new
            {
                photo.ReworkRecordId,
                Photo = new WorkshopPhotoReadModel(photo.ProductionStageProgressId, file.Id, file.OriginalFileName,
                    file.ContentType, file.FileSize)
            }).ToListAsync(ct) : [];
        var photosByWorkshop = photos.Where(item => item.ReworkRecordId is null)
            .ToLookup(item => item.Photo.ProgressId, item => item.Photo);
        var photosByRework = photos.Where(item => item.ReworkRecordId.HasValue)
            .ToLookup(item => item.ReworkRecordId!.Value, item => item.Photo);
        var reworks = await (from item in db.ReworkRecords.AsNoTracking()
                             join actor in db.ProjectUsers on item.RecordedByUserId equals actor.Id
                             where progressIds.Contains(item.ProductionStageProgressId)
                             orderby item.RecordedAt descending
                             select new ReworkReadModel(item.ProductionStageProgressId, item.ReasonType.ToString(),
                                 item.Note, item.RecordedByUserId, item.RecordedAt, item.Id, actor.Name,
                                 Array.Empty<WorkshopPhotoReadModel>())).ToListAsync(ct);

        var changes = await (
            from change in db.ProductionProgressHistories.AsNoTracking()
            join user in db.ProjectUsers on change.ChangedByUserId equals user.Id
            where progressIds.Contains(change.ProductionStageProgressId)
            orderby change.ChangedAt descending
            select new ProgressChange(change.ProductionStageProgressId, change.PreviousStatus.ToString(),
                change.NewStatus.ToString(), change.ChangedAt, user.Name, change.Id, change.Notes)).ToListAsync(ct);
        var workshopEvents = includeDetails ? await (
            from entry in db.ProductionWorkshopEvents.AsNoTracking()
            join actor in db.ProjectUsers on entry.ActorId equals actor.Id
            join assignee in db.ProjectUsers on entry.AssigneeId equals assignee.Id into assignees
            from assignee in assignees.DefaultIfEmpty()
            where progressIds.Contains(entry.ProductionStageProgressId)
            orderby entry.RecordedAt descending, entry.Id
            select new ProductionWorkshopEventReadModel(entry.Id, entry.ProductionStageProgressId, entry.Type.ToString(),
                actor.Name, assignee == null ? null : assignee.Name, entry.RecordedAt)).ToListAsync(ct) : [];
        var actorIds = orders.SelectMany(o => new[] { o.CreatedByUserId, o.UpdatedByUserId }).Distinct().ToArray();
        var actors = await db.ProjectUsers.Where(u => actorIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.Name, ct);
        return orders.Select(order =>
        {
            var project = projectMap[order.ProjectId];
            var initial = revisionMap[order.InitialDrawingRevisionId];
            var current = revisionMap[order.CurrentDrawingRevisionId];
            var workshopViews = workshops.Where(item => item.ProductionOrderId == order.Id).Select(item => item with
            {
                History = changes.Where(c => c.ProgressId == item.ProgressId).ToArray(),
                ReworkHistory = reworks.Where(entry => entry.ProgressId == item.ProgressId)
                    .Select(entry => entry with { Photos = photosByRework[entry.Id].ToArray() }).ToArray(),
                Events = workshopEvents.Where(entry => entry.ProgressId == item.ProgressId && entry.RecordedAt <= order.UpdatedAt).ToArray(),
                Photos = photosByWorkshop[item.ProgressId].ToArray()
            }).ToArray();
            var orderMilestones = milestones.Where(m => m.ProductionOrderId == order.Id && m.RecordedAt <= order.UpdatedAt).ToArray();
            var preassembly = orderMilestones.FirstOrDefault(m => m.Type == nameof(ProductionMilestoneType.Preassembly));
            var readiness = includeDetails ? ProductionReadiness.Evaluate(workshopViews.Select(view =>
                new WorkshopReadiness(view.WorkshopName, Enum.Parse<ProductionStageStatus>(view.Status),
                    view.History.FirstOrDefault()?.ChangedAt)).ToArray(),
                preassembly == null ? null : Enum.Parse<ProductionMilestoneOutcome>(preassembly.Outcome), preassembly?.RecordedAt,
                orderMilestones.Any(m => m.Type == nameof(ProductionMilestoneType.FinalQuality))) : null;
            return new ProductionOrderReadModel(
                order.Id, order.ProjectId, project.ProjectNumber, project.BrandNameSnapshot, project.MallNameSnapshot,
                order.OrderNumber, order.Scope, order.Status.ToString(),
                initial.RevisionNumber, initial.Stage, current.RevisionNumber, current.Stage,
                order.InitialDrawingRevisionId, order.CurrentDrawingRevisionId,
                actors[order.CreatedByUserId], actors[order.UpdatedByUserId], order.CreatedAt, order.UpdatedAt,
                workshopViews,
                adoptions.Where(adoption => adoption.ProductionOrderId == order.Id && adoption.AdoptedAt <= order.UpdatedAt).ToArray(),
                orderMilestones, readiness);
        }).ToList();
    }
}

public sealed record DrawingFileReadModel(Guid Id, string FileName, string ContentType, long FileSize, string Role);
public sealed record DrawingRevisionReadModel(
    Guid Id, Guid ProjectId, string ProjectNumber, string BrandName, string MallName,
    string Stage, string RevisionNumber, string ChangeScope, string ChangeReason,
    string? ChangeSummary, string? FeedbackOrChangeRequest, string? AffectedPagesOrAreas,
    bool IsCurrent, Guid CreatedByUserId, string CreatedByName, DateTime CreatedAt, IReadOnlyList<DrawingFileReadModel> Files);
public sealed record ReworkReadModel(Guid ProgressId, string Reason, string? Note, Guid RecordedByUserId, DateTime RecordedAt,
    Guid Id, string RecordedByName, IReadOnlyList<WorkshopPhotoReadModel> Photos);
public sealed record ProgressChange(Guid ProgressId, string PreviousStatus, string NewStatus, DateTime ChangedAt, string ChangedBy,
    Guid Id, string? Notes);
public sealed record WorkshopProgressReadModel(Guid ProgressId, Guid ProductionOrderId, string WorkshopName, string Status,
    IReadOnlyList<ReworkReadModel> ReworkHistory, IReadOnlyList<ProgressChange> History, Guid? ResponsibleUserId,
    string? ResponsibleUserName, string? Notes, DateTime? ConfirmedAt, IReadOnlyList<ProductionWorkshopEventReadModel> Events,
    DateTime? ActualStartedAt, DateOnly? ExpectedCompletionDate, IReadOnlyList<WorkshopPhotoReadModel> Photos);
public sealed record WorkshopPhotoReadModel(Guid ProgressId, Guid Id, string FileName, string ContentType,
    long FileSize);
public sealed record ProductionWorkshopEventReadModel(Guid Id, Guid ProgressId, string Type, string Actor,
    string? Assignee, DateTime RecordedAt);
public sealed record ProductionMilestoneReadModel(Guid Id, Guid ProductionOrderId, string Type, string Outcome,
    string RecordedByName, DateTime RecordedAt, string? Note);
public sealed record ProductionDrawingAdoptionReadModel(Guid Id, Guid ProductionOrderId,
    Guid PreviousRevisionId, string PreviousRevisionNumber, Guid AdoptedRevisionId, string AdoptedRevisionNumber,
    string AdoptedByName, DateTime AdoptedAt);
public sealed record ProductionOrderReadModel(
    Guid Id, Guid ProjectId, string ProjectNumber, string BrandName, string MallName,
    string OrderNumber, string Scope, string Status,
    string InitialDrawingRevisionNumber, string InitialDrawingStage,
    string CurrentDrawingRevisionNumber, string CurrentDrawingStage,
    Guid InitialDrawingRevisionId, Guid CurrentDrawingRevisionId, string CreatedByName, string UpdatedByName,
    DateTime CreatedAt, DateTime UpdatedAt, IReadOnlyList<WorkshopProgressReadModel> Workshops,
    IReadOnlyList<ProductionDrawingAdoptionReadModel> DrawingAdoptions,
    IReadOnlyList<ProductionMilestoneReadModel> Milestones, ProductionReadiness? Readiness);
