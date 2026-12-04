using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Projects;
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
            CancellationToken cancellationToken) =>
        {
            Project project;
            try
            {
                project = new Project(
                    request.ProjectNumber,
                    request.StoreId,
                    request.ProjectNature,
                    request.ProjectCategory,
                    request.OpeningDate,
                    request.BrandNameSnapshot,
                    request.MallNameSnapshot,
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

            var validationErrors = new Dictionary<string, string[]>();

            if (!await dbContext.Stores.AnyAsync(
                    store => store.Id == request.StoreId,
                    cancellationToken))
            {
                validationErrors["storeId"] = ["Store does not exist."];
            }

            if (!await dbContext.ProjectUsers.AnyAsync(
                    user => user.Id == project.CreatedByUserId,
                    cancellationToken))
            {
                validationErrors["createdByUserId"] = ["The authenticated user does not exist."];
            }

            if (request.ResponsibleDesignerId.HasValue &&
                !await dbContext.ProjectUsers.AnyAsync(
                    user => user.Id == request.ResponsibleDesignerId.Value,
                    cancellationToken))
            {
                validationErrors["responsibleDesignerId"] = ["Responsible designer does not exist."];
            }

            if (validationErrors.Count > 0)
            {
                return TypedResults.ValidationProblem(validationErrors);
            }

            dbContext.Projects.Add(project);
            await dbContext.SaveChangesAsync(cancellationToken);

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
    string ProjectNumber,
    Guid StoreId,
    ProjectNature ProjectNature,
    ProjectCategory ProjectCategory,
    DateOnly OpeningDate,
    string BrandNameSnapshot,
    string MallNameSnapshot,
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
