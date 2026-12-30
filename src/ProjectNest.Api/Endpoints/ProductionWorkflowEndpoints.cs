using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static partial class WorkflowEndpoints
{
    private const string AssignWorkshopPermission = "production.workshop.assign";
    private const string UpdateWorkshopPermission = "production.workshop.progress";
    private const string PreassemblyPermission = "production.preassembly.inspect";
    private const string FirstQualityPermission = "production.quality.first.inspect";
    private const string FinalQualityPermission = "production.quality.final.inspect";
    private const string FinalApprovalPermission = "production.final.approve";

    private static void MapProductionOperations(WebApplication app, RouteGroupBuilder group)
    {
        MapWorkshopPhotoUpload(group);
        MapWorkshopReworkUpload(group);
        app.MapGet("/api/projects/{projectId:guid}/production/{orderId:guid}/assignees",
            async Task<IResult> (Guid projectId, Guid orderId, ClaimsPrincipal principal, ProjectNestDbContext db, CancellationToken ct) =>
            {
                if (!Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Forbid();
                var project = await db.Projects.AsNoTracking().SingleOrDefaultAsync(p => p.Id == projectId, ct);
                if (project is null || !await db.ProductionOrders.AnyAsync(o => o.Id == orderId && o.ProjectId == projectId, ct))
                    return Results.NotFound();
                if (!await HasWorkflowPermission(project, actor, AssignWorkshopPermission, principal, db, ct))
                    return Results.Forbid();
                return Results.Ok(await EligibleOwners(db, projectId).OrderBy(user => user.Name)
                    .Select(user => new { user.Id, user.Name }).ToListAsync(ct));
            }).RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);

        group.MapPost("/production/{orderId:guid}", (Guid projectId, Guid orderId, OrderChange request,
            ClaimsPrincipal principal, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var permission = request.Action switch
            {
                "start" or "cancel" => "",
                "adopt" => ProductionOrderPermission,
                "assign-workshop" => AssignWorkshopPermission,
                "complete-packing" => UpdateWorkshopPermission,
                "begin" or "finish" or "block" or "resume" or "not-applicable" or "applicable" or "rework" or "schedule-workshop" => UpdateWorkshopPermission,
                "preassembly" => PreassemblyPermission,
                "first-quality" => FirstQualityPermission,
                "final-quality" => FinalQualityPermission,
                "approve-final" or "complete" => FinalApprovalPermission,
                _ => null
            };
            if (permission is null) return Task.FromResult(Invalid("Unknown production action."));
            return Write(projectId, permission.Length == 0 ? null : permission, principal, db, ct, async (_, actor) =>
            {
                var order = await db.ProductionOrders.SingleOrDefaultAsync(o => o.Id == orderId && o.ProjectId == projectId, ct);
                if (order is null) return Results.NotFound();
                if (order.UpdatedAt != request.UpdatedAt) return Conflict("The order changed. Reload before making another change.");

                try
                {
                    switch (request.Action)
                    {
                        case "start": order.Start(actor); break;
                        case "cancel": order.Cancel(actor); break;
                        case "adopt":
                            if (request.RevisionId is not Guid id || !await CurrentProductionDrawing(db, projectId, id, ct))
                                return Invalid(CurrentProductionDrawingRequired);
                            db.ProductionDrawingAdoptions.Add(order.ChangeCurrentDrawingRevision(id, actor));
                            break;
                        case "preassembly":
                            return await RecordMilestone(db, order, ProductionMilestoneType.Preassembly, request, actor, ct);
                        case "first-quality":
                            return await RecordMilestone(db, order, ProductionMilestoneType.FirstQuality, request, actor, ct);
                        case "final-quality":
                            return await RecordMilestone(db, order, ProductionMilestoneType.FinalQuality, request, actor, ct);
                        case "complete-packing":
                            return await CompletePacking(db, order, actor, ct);
                        case "approve-final":
                        case "complete":
                            return await RecordMilestone(db, order, ProductionMilestoneType.FinalApproval, request, actor, ct);
                        default:
                            return await ChangeWorkshop(db, order, request, actor, ct);
                    }
                }
                catch (InvalidOperationException e) { return Conflict(e.Message); }
                return Results.Ok(new { order.Id });
            });
        });
    }

    private static async Task<IResult> CompletePacking(ProjectNestDbContext db, ProductionOrder order, Guid actor, CancellationToken ct)
    {
        if (order.Status != ProductionOrderStatus.InProduction)
            return Conflict("Start production before completing Packing & Shipping.");
        if (!(await GetReadiness(db, order.Id, ct)).PreassemblyPassed)
            return Conflict("Pass Pre-assembly Inspection before completing Packing & Shipping.");

        var progress = await (from item in db.ProductionStageProgresses
                              join workshop in db.Workshops on item.WorkshopId equals workshop.Id
                              where item.ProductionOrderId == order.Id && workshop.Name == Workshop.PackingAndShipping
                              select item).SingleOrDefaultAsync(ct);
        if (progress is null)
        {
            var candidates = await db.Workshops.Where(workshop => workshop.Name == Workshop.PackingAndShipping && workshop.IsActive)
                .Select(workshop => workshop.Id).ToListAsync(ct);
            if (candidates.Count != 1) return Conflict("Packing & Shipping must be available once in the catalogue.");
            progress = new ProductionStageProgress(order.Id, candidates[0]);
            db.ProductionStageProgresses.Add(progress);
        }

        progress.CompletePacking(actor);
        db.ProductionProgressHistories.AddRange(progress.StatusHistory);
        order.RecordWorkshopChange(actor);
        return Results.Ok(new { order.Id });
    }

    private static IQueryable<User> EligibleOwners(ProjectNestDbContext db, Guid projectId) =>
        db.ProjectUsers.AsNoTracking().Where(user => user.IsActive && (
            user.SystemRoles.Any(role => role.Code == SystemRoleCatalog.AdminCode || role.Code == SystemRoleCatalog.ManagerCode) ||
            (user.SystemRoles.Any(role => role.Code == SystemRoleCatalog.StaffCode) &&
             db.ProjectStageAssignments.Any(assignment => assignment.ProjectId == projectId &&
                assignment.UserId == user.Id && assignment.Stage == ProjectStage.Factory && assignment.EndedAt == null))));

    private static async Task<IResult> ChangeWorkshop(ProjectNestDbContext db, ProductionOrder order,
        OrderChange request, Guid actor, CancellationToken ct, Func<ReworkRecord, Task>? attachReworkPhotos = null)
    {
        var trades = Workshop.ProductionTrades.ToArray();
        var result = await (from progress in db.ProductionStageProgresses
                            join workshop in db.Workshops on progress.WorkshopId equals workshop.Id
                            where progress.ProductionOrderId == order.Id && progress.Id == request.ProgressId
                                && trades.Contains(workshop.Name)
                            select new { Progress = progress, workshop.Name }).SingleOrDefaultAsync(ct);

        if (request.Action == "assign-workshop")
        {
            if (request.AssigneeId is not Guid assigneeId || !await EligibleOwners(db, order.ProjectId).AnyAsync(u => u.Id == assigneeId, ct))
                return Invalid("Select an active user eligible for this project's Factory work.");
            var progress = result?.Progress;
            if (progress is null)
            {
                if (request.ProgressId.HasValue) return Results.NotFound();
                if (request.WorkshopName is not string workshopName || !trades.Contains(workshopName))
                    return Invalid("Select one of the six production workshops.");
                var candidates = await db.Workshops.Where(w => w.Name == workshopName && w.IsActive).Select(w => w.Id).ToListAsync(ct);
                if (candidates.Count != 1) return Conflict("This workshop must be available once in the catalogue.");
                if (await db.ProductionStageProgresses.AnyAsync(p => p.ProductionOrderId == order.Id && p.WorkshopId == candidates[0], ct))
                    return Conflict("This workshop already has a progress record. Reload the order.");
                progress = new ProductionStageProgress(order.Id, candidates[0]);
                db.ProductionStageProgresses.Add(progress);
            }
            db.ProductionWorkshopEvents.Add(progress.AssignResponsibility(assigneeId, actor));
            order.RecordWorkshopAssignment(actor);
            return Results.Ok(new { order.Id });
        }

        if (result is null) return Results.NotFound();
        var workshopProgress = result.Progress;
        if (workshopProgress.ResponsibleUserId != actor) return Results.Forbid();
        if (request.Action == "schedule-workshop")
        {
            var actualStart = request.ActualStartedAt?.UtcDateTime;
            if (actualStart.HasValue && await db.ProductionProgressHistories.AnyAsync(history =>
                history.ProductionStageProgressId == workshopProgress.Id && history.NewStatus == ProductionStageStatus.Completed &&
                history.ChangedAt < actualStart.Value, ct))
                return Invalid("The actual start time must be on or before the recorded completion.");
            order.RecordWorkshopScheduleChange(actor);
            workshopProgress.UpdateSchedule(actualStart, request.ExpectedCompletionDate);
            return Results.Ok(new { order.Id });
        }
        if (order.Status != ProductionOrderStatus.InProduction) return Conflict("Start production before changing workshop progress.");

        if (result.Name == Workshop.PackingAndShipping && request.Action is "begin" or "resume" or "finish" or "rework")
        {
            if (!(await GetReadiness(db, order.Id, ct)).PreassemblyPassed)
                return Conflict("Pass Pre-assembly Inspection before progressing Packing & Shipping.");
        }

        switch (request.Action)
        {
            case "begin": workshopProgress.Start(actor, request.Note); break;
            case "finish": workshopProgress.Complete(actor, request.Note); break;
            case "block": workshopProgress.Block(actor, request.Note); break;
            case "resume": workshopProgress.ResumeFromBlocked(actor, request.Note); break;
            case "not-applicable": workshopProgress.MarkNotApplicable(actor, request.Note); break;
            case "applicable": workshopProgress.MarkApplicable(actor, request.Note); break;
            case "rework":
                if (!Enum.TryParse<ReworkReasonType>(request.Reason, out var reason) || reason.ToString() != request.Reason)
                    return Invalid("Select a rework reason.");
                ReworkRecord rework;
                try { rework = workshopProgress.RecordRework(reason, actor, request.Note); }
                catch (InvalidOperationException e) { return Conflict(e.Message); }
                if (attachReworkPhotos is not null) await attachReworkPhotos(rework);
                break;
        }
        db.ProductionProgressHistories.AddRange(workshopProgress.StatusHistory);
        db.ReworkRecords.AddRange(workshopProgress.ReworkHistory);
        order.RecordWorkshopChange(actor);
        return Results.Ok(new { order.Id });
    }

    private static async Task<IResult> RecordMilestone(ProjectNestDbContext db, ProductionOrder order,
        ProductionMilestoneType type, OrderChange request, Guid actor, CancellationToken ct)
    {
        var outcome = ProductionMilestoneOutcome.Completed;
        if (type == ProductionMilestoneType.Preassembly)
        {
            if (!Enum.TryParse(request.Outcome, out outcome) ||
                outcome is not (ProductionMilestoneOutcome.Passed or ProductionMilestoneOutcome.Failed) ||
                outcome.ToString() != request.Outcome)
                return Invalid("Select Passed or Failed.");
            if (order.Status != ProductionOrderStatus.InProduction)
                return Conflict("The order must be in production for Pre-assembly Inspection.");
            var readiness = await GetReadiness(db, order.Id, ct);
            if (!readiness.PreassemblyReady)
                return Conflict("Complete the applicable workshops before Pre-assembly Inspection.");
            if (readiness.PreassemblyPassed)
                return Conflict("The current workshop work has already passed Pre-assembly Inspection.");
        }
        else
        {
            if (await db.ProductionMilestones.AnyAsync(m => m.ProductionOrderId == order.Id && m.Type == type, ct))
                return Conflict("This milestone has already been recorded.");
            if (type == ProductionMilestoneType.FinalApproval)
            {
                var readiness = await GetReadiness(db, order.Id, ct);
                if (!readiness.CanApproveFinal)
                    return Conflict("Complete the applicable workshops, pass Pre-assembly Inspection and complete Final Quality Inspection.");
                outcome = ProductionMilestoneOutcome.Approved;
            }
        }

        db.ProductionMilestones.Add(new ProductionMilestone(order.Id, type, outcome, actor, request.Note));
        if (type == ProductionMilestoneType.FinalApproval) order.Complete(actor);
        else order.RecordInspection(actor);
        return Results.Ok(new { order.Id });
    }

    private static async Task<ProductionReadiness> GetReadiness(ProjectNestDbContext db, Guid orderId, CancellationToken ct)
    {
        var workshops = await (from progress in db.ProductionStageProgresses.AsNoTracking()
                               join workshop in db.Workshops on progress.WorkshopId equals workshop.Id
                               where progress.ProductionOrderId == orderId
                               select new WorkshopReadiness(workshop.Name, progress.Status,
                                   db.ProductionProgressHistories.Where(h => h.ProductionStageProgressId == progress.Id)
                                       .Max(h => (DateTime?)h.ChangedAt))).ToListAsync(ct);
        var milestones = db.ProductionMilestones.AsNoTracking().Where(m => m.ProductionOrderId == orderId);
        var inspection = await milestones.Where(m => m.Type == ProductionMilestoneType.Preassembly)
            .OrderByDescending(m => m.RecordedAt).ThenByDescending(m => m.Id).FirstOrDefaultAsync(ct);
        var finalQuality = await milestones.AnyAsync(m => m.Type == ProductionMilestoneType.FinalQuality, ct);
        return ProductionReadiness.Evaluate(workshops, inspection?.Outcome, inspection?.RecordedAt, finalQuality);
    }
}
