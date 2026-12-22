using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static partial class WorkflowEndpoints
{
    private const string DesignApprovalPermission = "design.approval";
    private const string ProductionOrderPermission = "production.order.create";

    public sealed record ApproveRequest(Guid RevisionId);
    public sealed record CreateOrderRequest(string OrderNumber, string Scope, Guid RevisionId);
    public sealed record OrderChange(string Action, Guid? RevisionId, Guid? ProgressId,
        string? Reason, string? Note, DateTime UpdatedAt, Guid? AssigneeId = null, string? WorkshopName = null,
        string? Outcome = null, DateTimeOffset? ActualStartedAt = null, DateOnly? ExpectedCompletionDate = null);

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
            Write(projectId, DesignApprovalPermission, principal, db, ct, async userId =>
            {
                var design = await db.DrawingRevisions.SingleOrDefaultAsync(r => r.ProjectId == projectId
                    && r.Id == request.RevisionId && r.DrawingStage == DrawingStage.InitialDesign && r.IsCurrent, ct);
                if (design is null) return Conflict("Reload the current Initial Design revision before approval.");
                if (await db.DesignApprovals.AnyAsync(a => a.ProjectId == projectId && a.DrawingRevisionId == design.Id, ct))
                    return Conflict("This revision has already been approved.");
                db.DesignApprovals.Add(new DesignApproval(design, userId));
                return Results.Ok(new { id = projectId });
            }));

        app.MapGet("/api/projects/{projectId:guid}/design-approval", async (Guid projectId, ProjectNestDbContext db, CancellationToken ct) =>
            await (from approval in db.DesignApprovals.AsNoTracking()
                   join revision in db.DrawingRevisions on approval.DrawingRevisionId equals revision.Id
                   join actor in db.ProjectUsers on approval.ApprovedByUserId equals actor.Id
                   where approval.ProjectId == projectId
                   orderby approval.ApprovedAt descending
                   select new { approval.DrawingRevisionId, revision.RevisionNumber, approval.ApprovedAt, ApprovedBy = actor.Name })
                .ToListAsync(ct))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);

        group.MapPost("/production", (Guid projectId, CreateOrderRequest request, ClaimsPrincipal principal,
            ProjectNestDbContext db, CancellationToken ct) =>
            Write(projectId, ProductionOrderPermission, principal, db, ct, async userId =>
            {
                if (string.IsNullOrWhiteSpace(request.OrderNumber) || string.IsNullOrWhiteSpace(request.Scope))
                    return Invalid("Enter an order number and scope.");
                if (await db.ProductionOrders.AnyAsync(o => o.ProjectId == projectId, ct))
                    return Conflict("This project already has a Production Order.");
                var hasCurrentDesignApproval = await (
                    from approval in db.DesignApprovals
                    join drawing in db.DrawingRevisions on approval.DrawingRevisionId equals drawing.Id
                    where approval.ProjectId == projectId && drawing.ProjectId == projectId
                        && drawing.DrawingStage == DrawingStage.InitialDesign && drawing.IsCurrent
                    select approval).AnyAsync(ct);
                if (!hasCurrentDesignApproval)
                    return Conflict("Approve the current Initial Design before creating a Production Order.");
                if (!await CurrentProductionDrawing(db, projectId, request.RevisionId, ct))
                    return Invalid(CurrentProductionDrawingRequired);
                var trades = Workshop.ProductionTrades.ToArray();
                var workshops = await db.Workshops.Where(w => w.IsActive && trades.Contains(w.Name)).ToListAsync(ct);
                if (workshops.Count != trades.Length || workshops.Select(w => w.Name).Distinct().Count() != trades.Length)
                    return Conflict("The six production workshops must each be available once.");
                var order = new ProductionOrder(projectId, request.OrderNumber, request.Scope, request.RevisionId, userId);
                db.ProductionOrders.Add(order);
                foreach (var workshop in workshops)
                    db.ProductionStageProgresses.Add(new ProductionStageProgress(order.Id, workshop.Id));
                return Results.Created($"/api/production/orders/{order.Id}", new { order.Id });
            }));

        MapProductionOperations(app, group);
    }

    private const string CurrentProductionDrawingRequired = "Select the current Production Order drawing for this project with both a PDF and a DWG file.";

    private static Task<bool> CurrentProductionDrawing(ProjectNestDbContext db, Guid projectId, Guid id, CancellationToken ct) =>
        DrawingWriteEndpoints.WithProductionDrawingFiles(db.DrawingRevisions).AnyAsync(r => r.ProjectId == projectId && r.Id == id &&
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
        if (!await HasWorkflowPermission(project, userId, milestone, principal, db, ct)) return Results.Forbid();
        var result = await execute(userId);
        if (result is IStatusCodeHttpResult { StatusCode: >= 400 }) return result;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return result;
    }

    private static async Task<bool> HasWorkflowPermission(Project project, Guid userId, string? milestone,
        ClaimsPrincipal principal, ProjectNestDbContext db, CancellationToken ct)
    {
        var actor = await db.ProjectUsers.AsNoTracking().Include(u => u.MilestonePermissions).Include(u => u.SystemRoles)
            .AsSplitQuery().SingleOrDefaultAsync(u => u.Id == userId && u.IsActive, ct);
        if (actor is null) return false;

        bool HasRole(string code) => principal.IsInRole(code) && actor.SystemRoles.Any(role => role.Code == code);
        if (HasRole(SystemRoleCatalog.AdminCode)) return true;
        if (milestone is not null && !actor.MilestonePermissions.Any(grant => grant.PermissionCode == milestone)) return false;
        if (HasRole(SystemRoleCatalog.ManagerCode)) return true;
        if (!HasRole(SystemRoleCatalog.StaffCode)) return false;

        return milestone switch
        {
            null => project.ResponsibleDesignerId == userId,
            DesignApprovalPermission => project.ResponsibleDesignerId == userId ||
                await DrawingWriteEndpoints.HasEngineeringAssignment(db, project.Id, userId, ct),
            ProductionOrderPermission => project.ResponsibleDesignerId == userId ||
                await HasStageAssignment(db, project.Id, userId, ProjectStage.Factory, ct),
            PreassemblyPermission or FirstQualityPermission or FinalQualityPermission =>
                await HasStageAssignment(db, project.Id, userId, ProjectStage.QualityControl, ct),
            AssignWorkshopPermission or UpdateWorkshopPermission or FinalApprovalPermission =>
                await HasStageAssignment(db, project.Id, userId, ProjectStage.Factory, ct),
            _ => false
        };
    }

    private static Task<bool> HasStageAssignment(ProjectNestDbContext db, Guid projectId, Guid userId, ProjectStage stage,
        CancellationToken ct) =>
        db.ProjectStageAssignments.AnyAsync(assignment => assignment.ProjectId == projectId && assignment.UserId == userId
            && assignment.Stage == stage && assignment.EndedAt == null, ct);
}
