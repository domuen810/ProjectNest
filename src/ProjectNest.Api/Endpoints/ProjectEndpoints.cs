using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Contacts;
using ProjectNest.Domain.Stores;
using ProjectNest.Domain.Projects;
using ProjectNest.Application.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class ProjectEndpoints
{
    public static void MapProjectEndpoints(this WebApplication app)
    {
        app.MapGet("/api/projects", async (
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
                await dbContext.Projects
                    .AsNoTracking()
                    .ToListAsync(cancellationToken))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjects")
            .WithSummary("Retrieve projects")
            .WithDescription("Returns all projects.")
            .Produces<List<Project>>(StatusCodes.Status200OK);

        app.MapGet("/api/projects/register", async (ProjectNestDbContext db, ClaimsPrincipal principal, Guid? projectId, CancellationToken ct) =>
        {
            Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId);
            var productionDrawingsWithFiles = DrawingWriteEndpoints.WithProductionDrawingFiles(db.DrawingRevisions)
                .Where(revision => revision.DrawingStage == DrawingStage.ProductionOrder);
            var activeProductionOrders = db.ProductionOrders.Where(order => order.Status != ProductionOrderStatus.Cancelled);
            var activeWorkshopProgress = from order in activeProductionOrders
                                         join progress in db.ProductionStageProgresses on order.Id equals progress.ProductionOrderId
                                         select new { order.ProjectId, progress.Status };
            return await (
                from project in db.Projects.AsNoTracking()
                where !projectId.HasValue || project.Id == projectId.Value
                join user in db.ProjectUsers on project.ResponsibleDesignerId equals user.Id into designers
                from designer in designers.DefaultIfEmpty()
                select new
                {
                    project.Id, project.ProjectNumber, project.StoreId, project.BrandNameSnapshot,
                    project.MallNameSnapshot, project.ShopNumber, project.ProjectNature, project.ProjectCategory,
                    project.CounterType, project.OpeningDate, project.Status, project.CreatedAt,
                    project.ResponsibleDesignerId,
                    ResponsibleDesignerName = designer == null ? null : designer.Name,
                    HasEngineeringAssignment = db.ProjectStageAssignments.Any(a => a.ProjectId == project.Id &&
                        a.Stage == ProjectStage.Engineering && a.UserId == userId && a.EndedAt == null),
                    HasFactoryAssignment = db.ProjectStageAssignments.Any(a => a.ProjectId == project.Id &&
                        a.Stage == ProjectStage.Factory && a.UserId == userId && a.EndedAt == null),
                    HasQualityControlAssignment = db.ProjectStageAssignments.Any(a => a.ProjectId == project.Id &&
                        a.Stage == ProjectStage.QualityControl && a.UserId == userId && a.EndedAt == null),
                    HasProductionOrder = db.ProductionOrders.Any(order => order.ProjectId == project.Id),
                    ProductionStatus = ProjectLifecycleTimelineService.GetProductionStatus(
                        activeProductionOrders.Where(order => order.ProjectId == project.Id)
                            .GroupBy(order => order.ProjectId)
                            .Select(orders => EF.Functions.ArrayAgg(orders.Select(order => order.Status)))
                            .FirstOrDefault() ?? Array.Empty<ProductionOrderStatus>(),
                        activeWorkshopProgress.Where(progress => progress.ProjectId == project.Id)
                            .GroupBy(progress => progress.ProjectId)
                            .Select(workshops => EF.Functions.ArrayAgg(workshops.Select(progress => progress.Status)))
                            .FirstOrDefault() ?? Array.Empty<ProductionStageStatus>()),
                    Approval = (from approval in db.DesignApprovals
                                join actor in db.ProjectUsers on approval.ApprovedByUserId equals actor.Id
                                join revision in db.DrawingRevisions on approval.DrawingRevisionId equals revision.Id
                                where approval.ProjectId == project.Id && revision.DrawingStage == DrawingStage.InitialDesign && revision.IsCurrent
                                select new { approval.ApprovedAt, ApprovedBy = actor.Name, approval.DrawingRevisionId,
                                    revision.RevisionNumber }).FirstOrDefault(),
                    CurrentDrawings = db.DrawingRevisions.Where(r => r.ProjectId == project.Id && r.IsCurrent)
                        .Select(r => new { r.Id, Stage = r.DrawingStage.ToString(), r.RevisionNumber,
                            HasProductionFiles = productionDrawingsWithFiles.Any(revision => revision.Id == r.Id) }).ToList()
                }).ToListAsync(ct);
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjectRegister");

        app.MapGet("/api/projects/{id:guid}", async Task<Results<Ok<Project>, NotFound>> (
            Guid id,
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
        {
            var project = await dbContext.Projects
                .AsNoTracking()
                .SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);

            return project is null
                ? TypedResults.NotFound()
                : TypedResults.Ok(project);
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjectById")
            .WithSummary("Retrieve a project")
            .WithDescription("Returns a project by ID.")
            .Produces<Project>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound);

        app.MapPut("/api/projects/{id:guid}", async Task<IResult> (
            Guid id,
            SaveProjectRequest request,
            ClaimsPrincipal principal,
            ProjectNestDbContext dbContext,
            IProjectCreationReferenceService references,
            CancellationToken cancellationToken) =>
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
            var project = await ProjectForWrite(dbContext, id)
                .Include(candidate => candidate.ResponsibleDesignerAssignmentHistory)
                .SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);
            if (project is null)
            {
                return TypedResults.NotFound();
            }

            if (request.UpdatedAt != project.UpdatedAt)
            {
                return Results.Conflict(new { message = "This Project has changed. Reload it before saving." });
            }
            if (!Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var updatedByUserId) ||
                !await dbContext.ProjectUsers.AnyAsync(user => user.Id == updatedByUserId, cancellationToken))
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["updatedByUserId"] = ["The authenticated user does not exist in the Project workspace."]
                });
            }

            var designerChanged = request.ResponsibleDesignerId != project.ResponsibleDesignerId;
            if (designerChanged && request.ResponsibleDesignerId is null)
            {
                return CreateValidationProblem("responsibleDesignerId", "A Designer assignment cannot be cleared.");
            }
            if (designerChanged && request.ResponsibleDesignerId is Guid designerId &&
                !await references.IsEligibleDesignerAsync(designerId, cancellationToken))
            {
                return CreateValidationProblem("responsibleDesignerId", "Select an active user with the Designer job position.");
            }
            if (project.MeasuredArea != request.MeasuredArea && string.IsNullOrWhiteSpace(request.MeasuredAreaChangeReason))
            {
                return CreateValidationProblem("measuredAreaChangeReason", "Enter a reason for the measured area change.");
            }

            var destination = await LoadStoreAsync(dbContext, request.StoreId, cancellationToken);
            var changingStore = project.StoreId != request.StoreId;
            if (destination is null || !destination.Matches(request) || (changingStore && !destination.IsEligible))
            {
                return CreateValidationProblem("storeId", StoreError);
            }
            var store = destination.Store;
            var previousStore = changingStore
                ? await dbContext.Stores.AsNoTracking().SingleAsync(x => x.Id == project.StoreId, cancellationToken)
                : store;
            var brandChanged = previousStore.BrandId != store.BrandId ||
                (project.BrandContactName, project.BrandContactPosition, project.BrandContactPhone, project.BrandContactEmail) !=
                (request.BrandContactName, request.BrandContactPosition, request.BrandContactPhone, request.BrandContactEmail);
            var mallChanged = previousStore.MallId != store.MallId ||
                (project.MallContactName, project.MallContactPosition, project.MallContactPhone, project.MallContactEmail) !=
                (request.MallContactName, request.MallContactPosition, request.MallContactPhone, request.MallContactEmail);

            try
            {
                project.UpdateClassification(request.ProjectNature, request.ProjectCategory, request.CounterType,
                    request.HasIntegratedBeautyRoom, request.RequiresTemporaryCounter, request.TemporaryCounterNotes, updatedByUserId);
                project.UpdateExistingCounter(request.HasExistingCounter, request.ExistingCounterLocationRelation,
                    request.RequiresExistingCounterRemoval, request.ExistingCounterRemovalReason, updatedByUserId);
                project.UpdatePaymentShares(request.BrandPaymentPercentage, request.MallPaymentPercentage, updatedByUserId);
                project.ChangeOpeningDate(request.OpeningDate, updatedByUserId);
                if (changingStore)
                {
                    project.ChangeStore(store.Id, destination.BrandName, destination.MallName, store.ShopNumber, updatedByUserId);
                }
                project.UpdateFloor(request.Floor, updatedByUserId);
                project.UpdateInitialArea(request.InitialArea, updatedByUserId);
                project.ChangeMeasuredArea(request.MeasuredArea, updatedByUserId, request.MeasuredAreaChangeReason ?? "");
                project.UpdateInitialRequirements(request.InitialRequirements, updatedByUserId);
                project.UpdateBrandContact(request.BrandContactName, request.BrandContactPosition,
                    request.BrandContactPhone, request.BrandContactEmail, updatedByUserId);
                project.UpdateMallContact(request.MallContactName, request.MallContactPosition,
                    request.MallContactPhone, request.MallContactEmail, updatedByUserId);
                if (designerChanged && request.ResponsibleDesignerId is Guid newDesigner)
                {
                    project.AssignResponsibleDesigner(newDesigner, updatedByUserId);
                    dbContext.ProjectAssignments.Add(project.ResponsibleDesignerAssignmentHistory.Last());
                }
            }
            catch (ArgumentException exception)
            {
                return CreateValidationProblem(exception.ParamName ?? "request", exception.Message);
            }
            catch (InvalidOperationException exception)
            {
                return Results.Conflict(new { message = exception.Message });
            }

            await AddFirstContactsAsync(dbContext, store, project, brandChanged, mallChanged, cancellationToken);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            return TypedResults.Ok(project);
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects)
            .WithName("UpdateProject")
            .WithSummary("Update an existing project")
            .Produces<Project>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound)
            .Produces(StatusCodes.Status409Conflict)
            .ProducesValidationProblem();

        app.MapDelete("/api/projects/{id:guid}", async Task<IResult> (
            Guid id,
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
            var project = await ProjectForWrite(dbContext, id)
                .Include(candidate => candidate.StatusHistory)
                .Include(candidate => candidate.ResponsibleDesignerAssignmentHistory)
                .Include(candidate => candidate.OpeningDateHistory)
                .Include(candidate => candidate.MeasuredAreaHistory)
                .SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);
            if (project is null)
            {
                return Results.NotFound();
            }

            var hasHistory = project.StatusHistory.Count > 0 ||
                project.ResponsibleDesignerAssignmentHistory.Any(assignment =>
                    assignment.EndedAt.HasValue || assignment.AssignedAt != project.CreatedAt) ||
                project.OpeningDateHistory.Count > 0 ||
                project.MeasuredAreaHistory.Count > 0;
            var hasOperationalRecords =
                await dbContext.ProjectStageAssignments.AnyAsync(a => a.ProjectId == id, cancellationToken) ||
                await dbContext.SurveyWorkOrders.AnyAsync(order => order.ProjectId == id, cancellationToken) ||
                await dbContext.DrawingRevisions.AnyAsync(revision => revision.ProjectId == id, cancellationToken) ||
                await dbContext.ProductionOrders.AnyAsync(order => order.ProjectId == id, cancellationToken);

            if (hasHistory || hasOperationalRecords)
            {
                return Results.Conflict(new
                {
                    message = "Projects with history or operational records cannot be deleted."
                });
            }

            // A Designer selected during creation produces an initial assignment even on a brand-new Project.
            dbContext.ProjectAssignments.RemoveRange(project.ResponsibleDesignerAssignmentHistory);
            dbContext.Projects.Remove(project);
            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException exception) when (exception.InnerException is Npgsql.PostgresException
                { SqlState: Npgsql.PostgresErrorCodes.ForeignKeyViolation })
            {
                return Results.Conflict(new
                {
                    message = "This Project has related records and cannot be deleted."
                });
            }

            return Results.NoContent();
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects)
            .WithName("DeleteProject")
            .WithSummary("Delete a project without history or operational records")
            .Produces(StatusCodes.Status204NoContent)
            .Produces(StatusCodes.Status404NotFound)
            .Produces(StatusCodes.Status409Conflict);

        app.MapPost("/api/projects", async Task<Results<Created<Project>, ValidationProblem>> (
            SaveProjectRequest request,
            ClaimsPrincipal principal,
            ProjectNestDbContext dbContext,
            IProjectCreationReferenceService references,
            IProjectNumberSequence sequence,
            CancellationToken cancellationToken) =>
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
            var destination = await LoadStoreAsync(dbContext, request.StoreId, cancellationToken);
            if (destination is null || !destination.Matches(request) || !destination.IsEligible)
            {
                return CreateValidationProblem("storeId", StoreError);
            }
            var store = destination.Store;
            var storeCategory = store.StoreType switch
            {
                StoreType.PermanentCounter => ProjectCategory.PermanentCounter,
                StoreType.IndependentBeautyRoom => ProjectCategory.IndependentBeautyRoom,
                _ => (ProjectCategory?)null
            };
            if (request.ProjectCategory != storeCategory)
            {
                return CreateValidationProblem("projectCategory", "Project Category must match the selected Store Type.");
            }
            var validationErrors = new Dictionary<string, string[]>();
            var createdAt = DateTime.UtcNow;
            var year = ProjectNumbering.CreationYear(createdAt);
            string generatedProjectNumber;
            do
            {
                var number = await sequence.NextAsync(store.BrandId, store.MallId, year, cancellationToken);
                generatedProjectNumber = ProjectNumbering.Format(destination.BrandCode, destination.MallCode, year, number);
            } while (await dbContext.Projects.AnyAsync(project => project.ProjectNumber == generatedProjectNumber, cancellationToken));
            Project project;
            try
            {
                project = new Project(
                    generatedProjectNumber,
                    request.StoreId,
                    request.ProjectNature,
                    request.ProjectCategory,
                    request.OpeningDate,
                    destination.BrandName,
                    destination.MallName,
                    Guid.Parse(principal.FindFirstValue(ClaimTypes.NameIdentifier)!),
                    request.BrandPaymentPercentage,
                    request.MallPaymentPercentage,
                    request.MallContactName,
                    request.MallContactPhone,
                    request.CounterType,
                    request.HasIntegratedBeautyRoom,
                    request.RequiresTemporaryCounter,
                    request.TemporaryCounterNotes,
                    request.HasExistingCounter,
                    request.ExistingCounterLocationRelation,
                    request.RequiresExistingCounterRemoval,
                    request.ExistingCounterRemovalReason,
                    request.InitialArea,
                    request.MeasuredArea,
                    request.Floor,
                    store.ShopNumber,
                    request.InitialRequirements,
                    request.ResponsibleDesignerId,
                    request.BrandContactName,
                    request.BrandContactPosition,
                    request.BrandContactPhone,
                    request.BrandContactEmail,
                    request.MallContactPosition,
                    request.MallContactEmail, createdAt);
            }
            catch (ArgumentException exception)
            {
                return CreateValidationProblem(
                    exception.ParamName ?? "request",
                    exception.Message);
            }

            if (!await dbContext.ProjectUsers.AnyAsync(
                    user => user.Id == project.CreatedByUserId,
                    cancellationToken))
            {
                validationErrors["createdByUserId"] = ["The authenticated user does not exist."];
            }

            if (request.ResponsibleDesignerId.HasValue &&
                !await references.IsEligibleDesignerAsync(
                    request.ResponsibleDesignerId.Value, cancellationToken))
            {
                validationErrors["responsibleDesignerId"] = ["Select an active user with the Designer job position."];
            }

            if (validationErrors.Count > 0)
            {
                await transaction.RollbackAsync(cancellationToken);
                return TypedResults.ValidationProblem(validationErrors);
            }

            await AddFirstContactsAsync(dbContext, store, project, true, true, cancellationToken);
            dbContext.Projects.Add(project);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return TypedResults.Created("/api/projects", project);
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects)
            .WithName("CreateProject")
            .WithSummary("Create a project")
            .WithDescription("Creates a project for an existing store.")
            .Produces<Project>(StatusCodes.Status201Created)
            .ProducesValidationProblem();
    }

    private const string StoreError = "Select a matching Pre-Opening or Open Store with a Shop Number, Store Type, active Brand and active Mall.";

    private sealed record ProjectStore(Store Store, string BrandName, string MallName, string BrandCode, string MallCode, bool Active)
    {
        public bool Matches(SaveProjectRequest request) =>
            Store.BrandId == request.BrandId && Store.MallId == request.MallId;
        public bool IsEligible => Active && Store.Status != StoreStatus.Closed && !string.IsNullOrWhiteSpace(Store.StoreCode) &&
            !string.IsNullOrWhiteSpace(Store.ShopNumber) && Store.StoreType.HasValue;
    }

    private static async Task<ProjectStore?> LoadStoreAsync(ProjectNestDbContext db, Guid id, CancellationToken ct)
    {
        // Brand edits lock the Brand before refreshing its Stores. Use the same order here.
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            SELECT 1 FROM "Brands" WHERE "Id" = (SELECT "BrandId" FROM "Stores" WHERE "Id" = {id}) FOR NO KEY UPDATE
            """, ct);
        return await (from store in db.Stores.FromSqlInterpolated($"SELECT * FROM \"Stores\" WHERE \"Id\" = {id} FOR UPDATE")
                      join brand in db.Brands on store.BrandId equals brand.Id
                      join mall in db.Malls on store.MallId equals mall.Id
                      select new ProjectStore(store, brand.Name, mall.Name, brand.Code, mall.Code, brand.IsActive && mall.IsActive))
            .SingleOrDefaultAsync(ct);
    }

    private static async Task AddFirstContactsAsync(ProjectNestDbContext db, Store store, Project project,
        bool brandChanged, bool mallChanged, CancellationToken ct)
    {
        // Serialize the first-contact check across different stores sharing the same owner.
        if (brandChanged && project.BrandContactName is { } brandName)
        {
            if (!await db.SavedContacts.AnyAsync(c => c.BrandId == store.BrandId && c.IsActive, ct))
            {
                db.SavedContacts.Add(new SavedContact(store.BrandId, null, brandName,
                    project.BrandContactPosition, project.BrandContactPhone, project.BrandContactEmail));
            }
        }
        if (mallChanged && project.MallContactName is { } mallName)
        {
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"Malls\" WHERE \"Id\" = {store.MallId} FOR NO KEY UPDATE", ct);
            if (!await db.SavedContacts.AnyAsync(c => c.MallId == store.MallId && c.IsActive, ct))
            {
                db.SavedContacts.Add(new SavedContact(null, store.MallId, mallName,
                    project.MallContactPosition, project.MallContactPhone, project.MallContactEmail));
            }
        }
    }

    private static IQueryable<Project> ProjectForWrite(ProjectNestDbContext dbContext, Guid id) =>
        dbContext.Projects
            .FromSqlInterpolated($"SELECT * FROM \"Projects\" WHERE \"Id\" = {id} FOR UPDATE")
            .AsSplitQuery();

    private static ValidationProblem CreateValidationProblem(string field, string message) =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]>
        {
            [field] = [message]
        });
}

/// <summary>Project form fields. Updates also carry the original timestamp and any measured area change reason.</summary>
public sealed record SaveProjectRequest(
    Guid BrandId,
    Guid MallId,
    Guid StoreId,
    ProjectNature ProjectNature,
    ProjectCategory ProjectCategory,
    DateOnly OpeningDate,
    decimal BrandPaymentPercentage,
    decimal MallPaymentPercentage,
    string? MallContactName = null,
    string? MallContactPhone = null,
    CounterType? CounterType = null,
    bool? HasIntegratedBeautyRoom = null,
    bool RequiresTemporaryCounter = false,
    string? TemporaryCounterNotes = null,
    bool? HasExistingCounter = null,
    ExistingCounterLocationRelation? ExistingCounterLocationRelation = null,
    bool RequiresExistingCounterRemoval = false,
    string? ExistingCounterRemovalReason = null,
    decimal? InitialArea = null,
    decimal? MeasuredArea = null,
    string? Floor = null,
    string? InitialRequirements = null,
    Guid? ResponsibleDesignerId = null,
    string? BrandContactName = null,
    string? BrandContactPosition = null,
    string? BrandContactPhone = null,
    string? BrandContactEmail = null,
    string? MallContactPosition = null,
    string? MallContactEmail = null,
    DateTime? UpdatedAt = null,
    string? MeasuredAreaChangeReason = null);
