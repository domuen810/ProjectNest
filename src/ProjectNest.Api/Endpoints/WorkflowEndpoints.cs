using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class WorkflowEndpoints
{
    public sealed record ApproveRequest(Guid RevisionId);
    public sealed record CreateOrderRequest(string OrderNumber, string Scope, Guid RevisionId);
    public sealed record OrderChange(string Action, Guid? RevisionId, Guid? ProgressId,
        string? Reason, string? Note, DateTime UpdatedAt);

    public static void MapWorkflowEndpoints(this WebApplication app)
    {
        var group = app.MapGroup("/api/projects/{projectId:guid}")
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);
        group.AddEndpointFilter(async (context, next) =>
        {
            var token = context.HttpContext.RequestServices.GetRequiredService<IAntiforgery>();
            if (!await token.IsRequestValidAsync(context.HttpContext))
                return Results.BadRequest("A valid request token is required.");
            return await next(context);
        });

        group.MapPost("/design-approval", (Guid projectId, ApproveRequest request, ClaimsPrincipal principal,
            ProjectNestDbContext db, CancellationToken ct) =>
            Write(projectId, "design.approval", principal, db, ct, async userId =>
            {
                if (await db.DesignApprovals.AnyAsync(a => a.ProjectId == projectId, ct))
                    return Conflict("This project already has a design approval.");
                var design = await db.DrawingRevisions.SingleOrDefaultAsync(r => r.ProjectId == projectId
                    && r.Id == request.RevisionId && r.DrawingStage == DrawingStage.InitialDesign && r.IsCurrent, ct);
                if (design is null) return Conflict("Reload the current Initial Design revision before approval.");
                db.DesignApprovals.Add(new DesignApproval(design, userId));
                return Results.Ok(new { id = projectId });
            }));

        group.MapPost("/production", (Guid projectId, CreateOrderRequest request, ClaimsPrincipal principal,
            ProjectNestDbContext db, CancellationToken ct) =>
            Write(projectId, "production.order.create", principal, db, ct, async userId =>
            {
                if (string.IsNullOrWhiteSpace(request.OrderNumber) || string.IsNullOrWhiteSpace(request.Scope))
                    return Invalid("Enter an order number and scope.");
                if (!await CurrentProductionDrawing(db, projectId, request.RevisionId, ct))
                    return Invalid("Select the current Production Order drawing for this project.");
                if (await db.ProductionOrders.AnyAsync(o => o.ProjectId == projectId && o.OrderNumber == request.OrderNumber.Trim(), ct))
                    return Conflict("The order number is already used in this project.");
                var workshops = await db.Workshops.Where(w => w.IsActive).ToListAsync(ct);
                if (workshops.Count == 0) return Conflict("No active workshops available.");
                var order = new ProductionOrder(projectId, request.OrderNumber, request.Scope, request.RevisionId, userId);
                db.ProductionOrders.Add(order);
                foreach (var workshop in workshops)
                    db.ProductionStageProgresses.Add(new ProductionStageProgress(order.Id, workshop.Id));
                return Results.Created($"/api/production/orders/{order.Id}", new { order.Id });
            }));

        group.MapPost("/production/{orderId:guid}", (Guid projectId, Guid orderId, OrderChange request,
            ClaimsPrincipal principal, ProjectNestDbContext db, CancellationToken ct) =>
        {
            string? milestone = request.Action switch
            {
                "complete" => "production.final.approve",
                "confirm" => "production.workshop.confirm",
                "begin" or "block" or "resume" or "rework" => "production.workshop.progress",
                "adopt" => "production.order.create",
                _ => null
            };
            return Write(projectId, milestone, principal, db, ct, async userId =>
            {
                var order = await db.ProductionOrders.SingleOrDefaultAsync(o => o.Id == orderId && o.ProjectId == projectId, ct);
                if (order is null) return Results.NotFound();
                if (order.UpdatedAt != request.UpdatedAt) return Conflict("Order changed. Reload before making another change.");
                try
                {
                    switch (request.Action)
                    {
                        case "start": order.Start(userId); break;
                        case "cancel": order.Cancel(userId); break;
                        case "complete":
                            if (await db.ProductionStageProgresses.AnyAsync(p => p.ProductionOrderId == order.Id &&
                                p.Status != ProductionStageStatus.Completed, ct))
                                return Conflict("Complete all workshops before closing this order.");
                            order.Complete(userId);
                            break;
                        case "adopt":
                            if (request.RevisionId is not Guid id || !await CurrentProductionDrawing(db, projectId, id, ct))
                                return Invalid("Select the current Production Order drawing for this project.");
                            order.ChangeCurrentDrawingRevision(id, userId);
                            break;
                        default:
                            if (order.Status != ProductionOrderStatus.InProduction) return Conflict("Start production first.");
                            var progress = await db.ProductionStageProgresses.SingleOrDefaultAsync(p =>
                                p.ProductionOrderId == order.Id && p.Id == request.ProgressId, ct);
                            if (progress is null) return Results.NotFound();
                            switch (request.Action)
                            {
                                case "begin": progress.Start(userId); break;
                                case "block": progress.Block(userId); break;
                                case "resume": progress.ResumeFromBlocked(userId); break;
                                case "confirm": progress.Complete(userId); break;
                                case "rework":
                                    if (!Enum.TryParse<ReworkReasonType>(request.Reason, out var reason) || !Enum.IsDefined(reason))
                                        return Invalid("Select a rework reason.");
                                    progress.RecordRework(reason, userId, request.Note);
                                    break;
                                default: return Invalid("Unknown production action.");
                            }
                            db.ProductionProgressHistories.AddRange(progress.StatusHistory);
                            db.ReworkRecords.AddRange(progress.ReworkHistory);
                            order.RecordWorkshopChange(userId);
                            break;
                    }
                }
                catch (InvalidOperationException e) { return Conflict(e.Message); }
                return Results.Ok(new { order.Id });
            });
        });
    }

    private static Task<bool> CurrentProductionDrawing(ProjectNestDbContext db, Guid projectId, Guid id, CancellationToken ct) =>
        db.DrawingRevisions.AnyAsync(r => r.ProjectId == projectId && r.Id == id &&
            r.DrawingStage == DrawingStage.ProductionOrder && r.IsCurrent, ct);

    private static IResult Conflict(string detail) => Results.Problem(detail, statusCode: 409);
    private static IResult Invalid(string detail) => Results.Problem(detail, statusCode: 400);

    private static async Task<IResult> Write(Guid projectId, string? milestone, ClaimsPrincipal principal,
        ProjectNestDbContext db, CancellationToken ct, Func<Guid, Task<IResult>> execute)
    {
        if (!Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Results.Forbid();
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Serialize against revision replacement and designer reassignment as well as other order changes.
        var project = await db.Projects.FromSqlInterpolated($"SELECT * FROM \"Projects\" WHERE \"Id\" = {projectId} FOR UPDATE")
            .SingleOrDefaultAsync(ct);
        if (project is null) return Results.NotFound();
        var actor = await db.ProjectUsers.Include(u => u.MilestonePermissions).Include(u => u.SystemRoles)
            .AsSplitQuery().SingleOrDefaultAsync(u => u.Id == userId && u.IsActive, ct);
        if (actor is null) return Results.Forbid();
        bool HasRole(string code) => principal.IsInRole(code) && actor.SystemRoles.Any(role => role.Code == code);
        if (!HasRole(SystemRoleCatalog.AdminCode))
        {
            if (!HasRole(SystemRoleCatalog.ManagerCode) &&
                !(HasRole(SystemRoleCatalog.StaffCode) && project.ResponsibleDesignerId == userId)) return Results.Forbid();
            if (milestone != null && !actor.MilestonePermissions.Any(m => m.PermissionCode == milestone)) return Results.Forbid();
        }
        var result = await execute(userId);
        if (result is IStatusCodeHttpResult { StatusCode: >= 400 }) return result;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return result;
    }
}
