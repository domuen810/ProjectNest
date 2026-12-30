using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class ProjectWorkspaceEndpoints
{
    public sealed record StatusInput(string Action, string? Reason, DateTime UpdatedAt);
    public sealed record AssignmentInput(Guid UserId, string Stage);
    private sealed record HistoryEntry(string Event, string Detail, Guid Actor, DateTime At);

    public static void MapProjectWorkspaceEndpoints(this WebApplication app)
    {
        var projects = app.MapGroup("/api/projects").RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);
        var writes = projects.MapGroup("/{id:guid}").RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects);
        writes.AddEndpointFilter(async (ctx, next) =>
        {
            var token = ctx.HttpContext.RequestServices.GetRequiredService<IAntiforgery>();
            if (!await token.IsRequestValidAsync(ctx.HttpContext))
                return Error("Refresh the page and try again.", 400);
            try { return await next(ctx); }
            catch (ArgumentException ex) { return Error(ex.Message, 400); }
            catch (InvalidOperationException ex) { return Error(ex.Message, 409); }
        });

        writes.MapPost("/status", (Guid id, StatusInput input, ClaimsPrincipal principal, ProjectNestDbContext db, CancellationToken ct) =>
            Write(id, principal, db, ct, (project, actor) =>
            {
                if (input.UpdatedAt != project.UpdatedAt)
                    return Task.FromResult(Error("The project changed. Reload it before changing its status.", 409));
                switch (input.Action)
                {
                    case "pause": project.Pause(actor, input.Reason ?? ""); break;
                    case "resume": project.Resume(actor, input.Reason); break;
                    case "cancel": project.Cancel(actor, input.Reason ?? ""); break;
                    case "complete": project.Complete(actor, input.Reason); break;
                    default: return Task.FromResult(Error("Select a valid status action.", 400));
                }
                db.ProjectStatusChanges.Add(project.StatusHistory.Last());
                return Task.FromResult(Results.NoContent());
            }));

        projects.MapGet("/workspace-token", (HttpContext http, IAntiforgery tokens) =>
            new { RequestToken = tokens.GetAndStoreTokens(http).RequestToken })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects);

        writes.MapGet("/stage-assignees", (ProjectNestDbContext db, CancellationToken ct) =>
            db.ProjectUsers.AsNoTracking()
                .Where(u => u.IsActive && u.SystemRoles.Any(r => r.Code == SystemRoleCatalog.StaffCode))
                .OrderBy(u => u.Name).Select(u => new { u.Id, u.Name, u.Email }).ToListAsync(ct));

        writes.MapPost("/stage-assignments", (Guid id, AssignmentInput input, ClaimsPrincipal principal,
            ProjectNestDbContext db, CancellationToken ct) => Write(id, principal, db, ct, async (project, actor) =>
            {
                if (!Enum.TryParse<ProjectStage>(input.Stage, out var stage) || stage.ToString() != input.Stage)
                    return Error("Select a project stage.", 400);
                if (!await db.ProjectUsers.AnyAsync(u => u.Id == input.UserId && u.IsActive &&
                    u.SystemRoles.Any(r => r.Code == SystemRoleCatalog.StaffCode), ct))
                    return Error("Select an active staff member.", 400);
                if (await db.ProjectStageAssignments.AnyAsync(x => x.ProjectId == id && x.Stage == stage &&
                    x.UserId == input.UserId && x.EndedAt == null, ct)) return Error("This user is already assigned to that stage.", 409);
                db.ProjectStageAssignments.Add(new ProjectStageAssignment(id, input.UserId, stage, actor));
                return Results.NoContent();
            }));

        writes.MapPost("/stage-assignments/{assignmentId:guid}/end", (Guid id, Guid assignmentId, ClaimsPrincipal principal,
            ProjectNestDbContext db, CancellationToken ct) => Write(id, principal, db, ct, async (project, actor) =>
            {
                var assignment = await db.ProjectStageAssignments.SingleOrDefaultAsync(x => x.ProjectId == id && x.Id == assignmentId, ct);
                if (assignment == null) return Results.NotFound();
                assignment.End(actor);
                return Results.NoContent();
            }));

        projects.MapGet("/{id:guid}/workspace", async Task<IResult> (Guid id, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var project = await db.Projects.AsNoTracking().AsSplitQuery()
                .Include(p => p.StatusHistory).Include(p => p.ResponsibleDesignerAssignmentHistory)
                .SingleOrDefaultAsync(p => p.Id == id, ct);
            if (project == null) return Results.NotFound();
            var assignments = await db.ProjectStageAssignments.AsNoTracking().Where(a => a.ProjectId == id)
                .OrderBy(a => a.AssignedAt).ToListAsync(ct);
            var userIds = project.StatusHistory.Select(x => x.ChangedByUserId)
                .Concat(project.ResponsibleDesignerAssignmentHistory.SelectMany(x => new[] { x.DesignerUserId, x.AssignedByUserId }))
                .Concat(project.OpeningDateHistory.Select(x => x.ChangedByUserId))
                .Concat(project.MeasuredAreaHistory.Select(x => x.ChangedByUserId))
                .Concat(assignments.SelectMany(x => new[] { x.UserId, x.AssignedByUserId, x.EndedByUserId ?? Guid.Empty }))
                .Append(project.ResponsibleDesignerId ?? Guid.Empty).Distinct().ToArray();
            var users = await db.ProjectUsers.Where(u => userIds.Contains(u.Id)).ToDictionaryAsync(u => u.Id, u => u.Name, ct);
            var workshops = await (from progress in db.ProductionStageProgresses
                                   join order in db.ProductionOrders on progress.ProductionOrderId equals order.Id
                                   join workshop in db.Workshops on progress.WorkshopId equals workshop.Id
                                   join owner in db.ProjectUsers on progress.ResponsibleUserId equals (Guid?)owner.Id into owners
                                   from owner in owners.DefaultIfEmpty()
                                   where order.ProjectId == id && progress.Status != ProjectNest.Domain.Production.ProductionStageStatus.NotApplicable
                                   orderby order.OrderNumber, workshop.Name
                                   select new { order.OrderNumber, workshop.Name, OwnerId = progress.ResponsibleUserId, Owner = owner == null ? null : owner.Name }).ToListAsync(ct);
            var surveys = await db.SurveyWorkOrders.AsNoTracking().Where(x => x.ProjectId == id)
                .Include(x => x.Visits).ThenInclude(v => v.Personnel).ToListAsync(ct);
            var approvals = await (from a in db.DesignApprovals
                                  join revision in db.DrawingRevisions on a.DrawingRevisionId equals revision.Id
                                  join user in db.ProjectUsers on a.ApprovedByUserId equals user.Id
                                  where a.ProjectId == id
                                  orderby a.ApprovedAt descending
                                  select new { a.ApprovedAt, ApprovedBy = user.Name, revision.RevisionNumber, revision.IsCurrent })
                                  .ToListAsync(ct);
            var history = project.StatusHistory.Select(x => new HistoryEntry("Project status",
                $"{x.PreviousStatus} → {x.NewStatus}" + (x.Reason == null ? "" : $" · {x.Reason}"), x.ChangedByUserId, x.ChangedAt))
                .Concat(project.ResponsibleDesignerAssignmentHistory.Select(x => new HistoryEntry("Designer assigned",
                    users.GetValueOrDefault(x.DesignerUserId, "Unknown user"), x.AssignedByUserId, x.AssignedAt)))
                .Concat(project.OpeningDateHistory.Select(x => new HistoryEntry("Opening date",
                    $"{x.PreviousValue:yyyy-MM-dd} → {x.NewValue:yyyy-MM-dd}", x.ChangedByUserId, x.ChangedAt)))
                .Concat(project.MeasuredAreaHistory.Select(x => new HistoryEntry("Measured area",
                    $"{x.PreviousValue?.ToString() ?? "—"} → {x.NewValue?.ToString() ?? "—"} m² · {x.Reason}", x.ChangedByUserId, x.ChangedAt)))
                .Concat(assignments.Select(x => new HistoryEntry("Stage assignment", $"{x.Stage} · {users.GetValueOrDefault(x.UserId)}", x.AssignedByUserId, x.AssignedAt)))
                .Concat(assignments.Where(x => x.EndedAt.HasValue).Select(x => new HistoryEntry("Stage assignment ended",
                    $"{x.Stage} · {users.GetValueOrDefault(x.UserId)}", x.EndedByUserId!.Value, x.EndedAt!.Value)));
            return Results.Ok(new
            {
                ResponsibleDesignerName = project.ResponsibleDesignerId is Guid designer ? users.GetValueOrDefault(designer) : null,
                Workshops = workshops,
                SurveyPersonnel = surveys.SelectMany(x => x.Visits).SelectMany(v => v.Personnel).Select(p => p.Name).Distinct(),
                Approval = approvals.FirstOrDefault(a => a.IsCurrent),
                Assignments = assignments.Where(x => x.EndedAt == null)
                    .Select(x => new { x.Id, x.UserId, Stage = x.Stage.ToString(), Name = users.GetValueOrDefault(x.UserId), x.AssignedAt }),
                History = history.Select(x => new { x.Event, x.Detail, Actor = users.GetValueOrDefault(x.Actor), x.At })
                    .Concat(approvals.Select(a => new { Event = "Design approved", Detail = $"Initial Design · Revision {a.RevisionNumber}", Actor = (string?)a.ApprovedBy, At = a.ApprovedAt }))
                    .OrderByDescending(x => x.At)
            });
        });
    }

    private static async Task<IResult> Write(Guid id, ClaimsPrincipal principal, ProjectNestDbContext db, CancellationToken ct,
        Func<Project, Guid, Task<IResult>> action)
    {
        if (!Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Forbid();
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var project = await db.Projects.FromSqlInterpolated($"SELECT * FROM \"Projects\" WHERE \"Id\" = {id} FOR UPDATE")
            .SingleOrDefaultAsync(ct);
        if (project == null) return Results.NotFound();
        var result = await action(project, actor);
        if (result is IStatusCodeHttpResult { StatusCode: >= 400 }) return result;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    private static IResult Error(string message, int status) => Results.Problem(message, statusCode: status);
}
