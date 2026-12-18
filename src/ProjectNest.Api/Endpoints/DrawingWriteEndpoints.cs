using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Files;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class DrawingWriteEndpoints
{
    public static void MapDrawingWriteEndpoints(this WebApplication app)
    {
        app.MapPost("/api/drawings", async (HttpRequest httpRequest, IAntiforgery antiforgery, ClaimsPrincipal principal,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            if (!await antiforgery.IsRequestValidAsync(httpRequest.HttpContext)) return Results.BadRequest("A valid request token is required.");
            if (!Guid.TryParse(httpRequest.Form["projectId"], out var projectId) ||
                !Enum.TryParse<DrawingStage>(httpRequest.Form["stage"], true, out var stage) || !Enum.IsDefined(stage) ||
                !Enum.TryParse<DrawingChangeScope>(httpRequest.Form["changeScope"], true, out var scope) || !Enum.IsDefined(scope) ||
                !Enum.TryParse<DrawingChangeReason>(httpRequest.Form["changeReason"], true, out var reason) || !Enum.IsDefined(reason))
            {
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["Select a valid Project, Stage, Change Scope, and Change Reason."] });
            }

            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Database.ExecuteSqlInterpolatedAsync($"SELECT \"Id\" FROM \"Projects\" WHERE \"Id\" = {projectId} FOR UPDATE", ct);
            var project = await db.Projects.SingleOrDefaultAsync(item => item.Id == projectId, ct);
            if (project is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["projectId"] = ["Project does not exist."] });

            var userId = GetUserId(principal);
            if (!CanManageDrawingProject(principal, project, userId)) return Results.Forbid();
            if (!await db.ProjectUsers.AnyAsync(user => user.Id == userId, ct)) return Results.Forbid();

            var files = httpRequest.Form.Files;
            if (files.Count == 0) return Results.ValidationProblem(new Dictionary<string, string[]> { ["files"] = ["Attach at least one revision file."] });

            var roles = httpRequest.Form["fileRoles"];
            var parsedRoles = new List<DrawingRevisionFileRole>();
            for (var index = 0; index < files.Count; index++)
            {
                if (!Enum.TryParse<DrawingRevisionFileRole>(roles.ElementAtOrDefault(index), true, out var fileRole) || !Enum.IsDefined(fileRole))
                {
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["fileRoles"] = ["Select a valid role for every attached file."] });
                }
                parsedRoles.Add(fileRole);
            }
            var fileTuples = new List<(StoredFile File, DrawingRevisionFileRole FileRole)>();
            var storageKeys = new List<string>();
            try
            {
                var revisions = await db.DrawingRevisions.Where(item => item.ProjectId == projectId && item.DrawingStage == stage).ToListAsync(ct);
                var previousCurrent = revisions.SingleOrDefault(item => item.IsCurrent);
                var numericNumbers = revisions.Select(item => int.TryParse(item.RevisionNumber, out var number) ? number : 0);
                var nextNumber = Math.Max(revisions.Count, numericNumbers.DefaultIfEmpty(0).Max()) + 1;
                var revisionNumber = nextNumber.ToString("D3");

                for (var index = 0; index < files.Count; index++)
                {
                    var upload = files[index];
                    var fileName = Path.GetFileName(upload.FileName);
                    var extension = Path.GetExtension(fileName);
                    var storageKey = Guid.NewGuid().ToString("N");
                    await using var stream = upload.OpenReadStream();
                    await storage.StoreAsync(storageKey, stream, ct);
                    storageKeys.Add(storageKey);
                    var storedFile = new StoredFile(fileName, string.IsNullOrWhiteSpace(upload.ContentType) ? "application/octet-stream" : upload.ContentType,
                        string.IsNullOrWhiteSpace(extension) ? "" : extension.TrimStart('.'), upload.Length, storageKey, userId);
                    db.StoredFiles.Add(storedFile);
                    fileTuples.Add((storedFile, parsedRoles[index]));
                }

                if (previousCurrent is not null)
                {
                    previousCurrent.MarkAsNotCurrent();
                    await db.SaveChangesAsync(ct);
                }
                var revision = new DrawingRevision(projectId, stage, revisionNumber, scope, reason, userId,
                    fileTuples, httpRequest.Form["changeSummary"], httpRequest.Form["feedbackOrChangeRequest"],
                    httpRequest.Form["affectedPagesOrAreas"]);
                db.DrawingRevisions.Add(revision);
                await db.SaveChangesAsync(ct);
                var result = (await OperationalReadEndpoints.GetDrawingRows(db, projectId, ct, revision.Id)).Single();
                await transaction.CommitAsync(ct);
                return Results.Created($"/api/drawings/{revision.Id}", result);
            }
            catch (ArgumentException exception)
            {
                await transaction.RollbackAsync(ct);
                foreach (var key in storageKeys) await storage.DeleteAsync(key, ct);
                return Results.ValidationProblem(new Dictionary<string, string[]> { [exception.ParamName ?? "request"] = [exception.Message] });
            }
            catch
            {
                await transaction.RollbackAsync(ct);
                foreach (var key in storageKeys) await storage.DeleteAsync(key, ct);
                throw;
            }
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("CreateDrawingRevision")
            .WithSummary("Create a server-numbered Drawing Revision and attach its files")
            .Accepts<IFormFileCollection>("multipart/form-data")
            .Produces(StatusCodes.Status201Created)
            .ProducesValidationProblem();
    }

    private static bool CanManageDrawingProject(ClaimsPrincipal principal, Project project, Guid userId)
    {
        var roles = principal.FindAll(ClaimTypes.Role).Select(claim => claim.Value).ToHashSet(StringComparer.Ordinal);
        var hasGlobalPermission = SystemRoleCatalog.All.Any(role =>
            roles.Contains(role.Code) && role.Permissions.Contains(SystemRoleCatalog.Permissions.ManageDrawings, StringComparer.Ordinal));
        if (hasGlobalPermission) return true;
        var hasAssignedPermission = SystemRoleCatalog.All.Any(role =>
            roles.Contains(role.Code) && role.Permissions.Contains(SystemRoleCatalog.Permissions.ManageAssignedDrawings, StringComparer.Ordinal));
        return hasAssignedPermission && project.ResponsibleDesignerId == userId;
    }

    private static Guid GetUserId(ClaimsPrincipal principal) =>
        Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
            ? userId
            : throw new InvalidOperationException("The authenticated user does not have a valid identifier.");
}
