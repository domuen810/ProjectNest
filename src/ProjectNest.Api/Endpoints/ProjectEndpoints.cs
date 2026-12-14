using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using ProjectNest.Domain.Identity;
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

        app.MapPost("/api/projects", async Task<Results<Created<Project>, ValidationProblem>> (
            CreateProjectRequest request,
            ClaimsPrincipal principal,
            ProjectNestDbContext dbContext,
            IProjectCreationReferenceService references,
            CancellationToken cancellationToken) =>
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
            var store = await dbContext.Stores
                .FromSqlInterpolated($"SELECT * FROM \"Stores\" WHERE \"Id\" = {request.StoreId} FOR UPDATE")
                .SingleOrDefaultAsync(cancellationToken);

            var validationErrors = new Dictionary<string, string[]>();
            if (store is null)
            {
                validationErrors["storeId"] = ["Store does not exist."];
            }
            else if (string.IsNullOrWhiteSpace(store.StoreCode) ||
                     string.IsNullOrWhiteSpace(store.UnitNumber) ||
                     store.StoreType is null)
            {
                validationErrors["storeId"] = ["Complete Store Code, Unit Number, and Store Type before creating a Project for this Store."];
            }
            else if (!await dbContext.Brands.AnyAsync(
                         brand => brand.Id == store.BrandId && brand.IsActive,
                         cancellationToken))
            {
                validationErrors["storeId"] = ["A Project can only be created using a Store associated with an Active Brand."];
            }
            else if (!await references.IsActiveMallAsync(store.MallId, cancellationToken))
            {
                validationErrors["storeId"] = ["A Project can only be created using a Store associated with an Active Mall."];
            }

            if (validationErrors.Count > 0)
            {
                await transaction.RollbackAsync(cancellationToken);
                return TypedResults.ValidationProblem(validationErrors);
            }

            var prefix = $"{store!.StoreCode}-";
            var existingNumbers = await dbContext.Projects.AsNoTracking()
                .Where(project => project.StoreId == store.Id && project.ProjectNumber.StartsWith(prefix))
                .Select(project => project.ProjectNumber)
                .ToListAsync(cancellationToken);
            var lastSequence = existingNumbers
                .Select(number => number[prefix.Length..])
                .Where(suffix => int.TryParse(suffix, out _))
                .Select(int.Parse)
                .DefaultIfEmpty(0)
                .Max();
            var generatedProjectNumber = $"{prefix}{lastSequence + 1:D3}";
            var brandNameSnapshot = await dbContext.Brands.AsNoTracking()
                .Where(brand => brand.Id == store.BrandId)
                .Select(brand => brand.Name)
                .SingleAsync(cancellationToken);
            var mallNameSnapshot = await dbContext.Malls.AsNoTracking()
                .Where(mall => mall.Id == store.MallId)
                .Select(mall => mall.Name)
                .SingleAsync(cancellationToken);

            Project project;
            try
            {
                project = new Project(
                    generatedProjectNumber,
                    request.StoreId,
                    request.ProjectNature,
                    request.ProjectCategory,
                    request.OpeningDate,
                    brandNameSnapshot,
                    mallNameSnapshot,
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
                    request.ShopNumber,
                    request.InitialRequirements,
                    request.ResponsibleDesignerId,
                    request.BrandContactName,
                    request.BrandContactPosition,
                    request.BrandContactPhone,
                    request.BrandContactEmail,
                    request.MallContactPosition,
                    request.MallContactEmail);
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

    private static ValidationProblem CreateValidationProblem(string field, string message) =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]>
        {
            [field] = [message]
        });
}

/// <summary>Request data for creating a Project.</summary>
public sealed record CreateProjectRequest(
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
    string? ShopNumber = null,
    string? InitialRequirements = null,
    Guid? ResponsibleDesignerId = null,
    string? BrandContactName = null,
    string? BrandContactPosition = null,
    string? BrandContactPhone = null,
    string? BrandContactEmail = null,
    string? MallContactPosition = null,
    string? MallContactEmail = null);
