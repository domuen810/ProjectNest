using System.Security.Claims;
using System.Globalization;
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
    private const string PdfExtension = "pdf";
    private const string DwgExtension = "dwg";
    private const string ProductionDrawingFilesRequired = "The Production Order drawing must include both a PDF and a DWG file.";

    public static void MapDrawingWriteEndpoints(this WebApplication app)
    {
        app.MapPost("/api/drawings", async (HttpRequest httpRequest, IAntiforgery antiforgery, ClaimsPrincipal principal,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            if (!httpRequest.HasFormContentType) return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
            if (!await antiforgery.IsRequestValidAsync(httpRequest.HttpContext)) return Results.BadRequest("A valid request token is required.");
            var form = await httpRequest.ReadFormAsync(ct);
            var firstVersion = bool.TryParse(form["firstVersion"], out var initialUpload) && initialUpload;
            var scope = DrawingChangeScope.FullSet;
            var reason = DrawingChangeReason.Other;
            if (!Guid.TryParse(form["projectId"], out var projectId) ||
                !Enum.TryParse<DrawingStage>(form["stage"], true, out var stage) || !Enum.IsDefined(stage) ||
                (!firstVersion && (!Enum.TryParse(form["changeScope"], true, out scope) || !Enum.IsDefined(scope) ||
                    !Enum.TryParse(form["changeReason"], true, out reason) || !Enum.IsDefined(reason))))
            {
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["request"] = ["Select a valid Project, Stage, Change Scope, and Change Reason."] });
            }

            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            await db.Database.ExecuteSqlInterpolatedAsync($"SELECT \"Id\" FROM \"Projects\" WHERE \"Id\" = {projectId} FOR UPDATE", ct);
            var project = await db.Projects.SingleOrDefaultAsync(item => item.Id == projectId, ct);
            if (project is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["projectId"] = ["Project does not exist."] });

            var userId = GetUserId(principal);
            if (!await CanManageDrawingProject(principal, project, userId, db, ct)) return Results.Forbid();

            var files = form.Files;
            if (files.Count == 0 || files.Any(file => file.Length == 0))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["files"] = ["Attach at least one revision file. Each file must contain data."] });
            if (stage == DrawingStage.ProductionOrder)
            {
                var extensions = files.Select(file => Path.GetExtension(file.FileName).TrimStart('.'))
                    .ToHashSet(StringComparer.OrdinalIgnoreCase);
                if (!extensions.Contains(PdfExtension) || !extensions.Contains(DwgExtension))
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["files"] = [ProductionDrawingFilesRequired] });
            }

            var roles = form["fileRoles"];
            if (roles.Count != files.Count)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["fileRoles"] = ["Select a valid role for every attached file."] });
            if (scope == DrawingChangeScope.Partial && string.IsNullOrWhiteSpace(form["affectedPagesOrAreas"]))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["affectedPagesOrAreas"] = ["Enter the affected pages or areas."] });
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
                if (firstVersion && revisions.Count > 0)
                    return Results.Problem("A version already exists. Reload the drawings and use Add Revision.", statusCode: StatusCodes.Status409Conflict);
                var previousCurrent = revisions.SingleOrDefault(item => item.IsCurrent);
                var numericNumbers = revisions.Select(item => int.TryParse(item.RevisionNumber, out var number) ? number : 0);
                var nextNumber = Math.Max(revisions.Count, numericNumbers.DefaultIfEmpty(0).Max()) + 1;
                var revisionNumber = nextNumber.ToString("D3", CultureInfo.InvariantCulture);

                for (var index = 0; index < files.Count; index++)
                {
                    var upload = files[index];
                    var fileName = Path.GetFileName(upload.FileName.Replace('\\', '/'));
                    var extension = Path.GetExtension(fileName);
                    var storageKey = Guid.NewGuid().ToString("N");
                    await using var stream = upload.OpenReadStream();
                    storageKeys.Add(storageKey);
                    await storage.StoreAsync(storageKey, stream, ct);
                    var storedFile = new StoredFile(fileName, string.IsNullOrWhiteSpace(upload.ContentType) ? "application/octet-stream" : upload.ContentType,
                        string.IsNullOrWhiteSpace(extension.TrimStart('.')) ? "bin" : extension.TrimStart('.'), upload.Length, storageKey, userId);
                    db.StoredFiles.Add(storedFile);
                    fileTuples.Add((storedFile, parsedRoles[index]));
                }

                if (previousCurrent is not null)
                {
                    previousCurrent.MarkAsNotCurrent();
                    await db.SaveChangesAsync(ct);
                }
                var revision = new DrawingRevision(projectId, stage, revisionNumber, scope, reason, userId,
                    fileTuples, form["changeSummary"], form["feedbackOrChangeRequest"], form["affectedPagesOrAreas"]);
                db.DrawingRevisions.Add(revision);
                await db.SaveChangesAsync(ct);
                var result = (await OperationalReadEndpoints.GetDrawingRows(db, projectId, ct, revision.Id)).Single();
                await transaction.CommitAsync(ct);
                return Results.Created($"/api/drawings/{revision.Id}", result);
            }
            catch (ArgumentException exception)
            {
                await transaction.RollbackAsync(CancellationToken.None);
                foreach (var key in storageKeys) await storage.DeleteAsync(key, CancellationToken.None);
                return Results.ValidationProblem(new Dictionary<string, string[]> { [exception.ParamName ?? "request"] = [exception.Message] });
            }
            catch
            {
                await transaction.RollbackAsync(CancellationToken.None);
                foreach (var key in storageKeys) await storage.DeleteAsync(key, CancellationToken.None);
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

    internal static IQueryable<DrawingRevision> WithProductionDrawingFiles(IQueryable<DrawingRevision> revisions) =>
        revisions.Where(revision => revision.FileAssociations.Any(file => file.StoredFile.FileExtension.ToLower() == PdfExtension) &&
            revision.FileAssociations.Any(file => file.StoredFile.FileExtension.ToLower() == DwgExtension));

    internal static Task<bool> HasEngineeringAssignment(ProjectNestDbContext db, Guid projectId, Guid userId, CancellationToken ct) =>
        db.ProjectStageAssignments.AnyAsync(assignment => assignment.ProjectId == projectId && assignment.UserId == userId &&
            assignment.Stage == ProjectStage.Engineering && assignment.EndedAt == null, ct);

    private static async Task<bool> CanManageDrawingProject(ClaimsPrincipal principal, Project project, Guid userId,
        ProjectNestDbContext db, CancellationToken ct)
    {
        var actor = await db.ProjectUsers.Include(user => user.SystemRoles)
            .SingleOrDefaultAsync(user => user.Id == userId && user.IsActive, ct);
        if (actor is null) return false;
        var roles = actor.SystemRoles.Select(role => role.Code).Where(principal.IsInRole).ToHashSet(StringComparer.Ordinal);
        var hasGlobalPermission = SystemRoleCatalog.All.Any(role =>
            roles.Contains(role.Code) && role.Permissions.Contains(SystemRoleCatalog.Permissions.ManageDrawings, StringComparer.Ordinal));
        if (hasGlobalPermission) return true;
        var hasAssignedPermission = SystemRoleCatalog.All.Any(role =>
            roles.Contains(role.Code) && role.Permissions.Contains(SystemRoleCatalog.Permissions.ManageAssignedDrawings, StringComparer.Ordinal));
        return hasAssignedPermission && (project.ResponsibleDesignerId == userId ||
            await HasEngineeringAssignment(db, project.Id, userId, ct));
    }

    private static Guid GetUserId(ClaimsPrincipal principal) =>
        Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
            ? userId
            : throw new InvalidOperationException("The authenticated user does not have a valid identifier.");
}
