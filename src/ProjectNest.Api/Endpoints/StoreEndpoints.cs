using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Stores;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Domain.Identity;
using ProjectNest.Application.Stores;

namespace ProjectNest.Api.Endpoints;

public static class StoreEndpoints
{
    public static void MapStoreEndpoints(this WebApplication app)
    {
        app.MapGet("/api/stores", (ProjectNestDbContext db, CancellationToken ct) =>
            Stores(db).ToListAsync(ct))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewDirectory)
            .WithName("GetStores");

        app.MapGet("/api/stores/{id:guid}", async (Guid id, ProjectNestDbContext db, CancellationToken ct) =>
            await Stores(db, id).SingleOrDefaultAsync(ct) is { } row ? Results.Ok(row) : Results.NotFound())
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewDirectory)
            .WithName("GetStoreById");

        app.MapPost("/api/stores", async Task<Results<Created<CreatedStoreResponse>, ValidationProblem>> (
            CreateStoreRequest request, StoreCreationService storeCreation, ProjectNestDbContext db,
            CancellationToken cancellationToken) =>
        {
            await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
            try
            {
                var store = await storeCreation.CreateAsync(
                    request.BrandId, request.MallId, request.ShopNumber, request.StoreType,
                    request.Status ?? StoreStatus.PreOpening, cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return TypedResults.Created($"/api/stores/{store.Id}", new CreatedStoreResponse(
                    store.Id, store.BrandId, store.MallId, store.StoreCode, store.ShopNumber,
                    store.StoreType!.Value, store.Status, store.CreatedAt, store.UpdatedAt));
            }
            catch (StoreCreationValidationException exception)
            {
                return TypedResults.ValidationProblem(exception.Errors);
            }
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory)
            .WithName("CreateStore")
            .WithSummary("Create a store")
            .WithDescription("Creates a store for an existing brand and mall.")
            .Produces<CreatedStoreResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem();

        app.MapPut("/api/stores/{id:guid}", async Task<Results<NoContent, NotFound, ValidationProblem>> (
            Guid id,
            UpdateStoreIdentityRequest request,
            IStoreCreationRepository references,
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
        {
            await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);
            var owners = await dbContext.Stores.Where(s => s.Id == id)
                .Select(s => new { s.BrandId, s.MallId }).SingleOrDefaultAsync(cancellationToken);
            if (owners is null) return TypedResults.NotFound();
            var brand = await references.GetBrandAsync(owners.BrandId, cancellationToken);
            var mall = await references.GetMallAsync(owners.MallId, cancellationToken);
            var store = await ForWrite(dbContext, id, cancellationToken);
            if (brand is null || mall is null || store is null) return TypedResults.NotFound();

            try
            {
                store.UpdateIdentityDetails(brand, mall, request.ShopNumber, request.StoreType);
                await dbContext.SaveChangesAsync(cancellationToken);
                await tx.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (ex.InnerException is Npgsql.PostgresException
                   { SqlState: Npgsql.PostgresErrorCodes.UniqueViolation })
            {
                return TypedResults.ValidationProblem(StoreCreationValidationException.Duplicate().Errors);
            }
            catch (ArgumentException exception)
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]> { [exception.ParamName ?? "request"] = [exception.Message] });
            }

            return TypedResults.NoContent();
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory)
            .WithName("UpdateStoreIdentity")
            .WithSummary("Complete Store identity details")
            .Produces(StatusCodes.Status204NoContent)
            .Produces(StatusCodes.Status404NotFound)
            .ProducesValidationProblem();

        app.MapPut("/api/stores/{id:guid}/status", async Task<IResult> (
            Guid id, StoreStatusRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var store = await ForWrite(db, id, ct);
            if (store is null) return Results.NotFound();
            try
            {
                if (input.Status == StoreStatus.Open) store.MarkAsOpen();
                else if (input.Status == StoreStatus.Closed) store.MarkAsClosed();
                else return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Choose Open or Closed."] });
            }
            catch (InvalidOperationException ex)
            {
                return Results.Conflict(new { message = ex.Message });
            }
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Results.NoContent();
        }).RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory);
    }

    private static Task<Store?> ForWrite(ProjectNestDbContext db, Guid id, CancellationToken ct) =>
        db.Stores.FromSql($"SELECT * FROM \"Stores\" WHERE \"Id\" = {id} FOR UPDATE").SingleOrDefaultAsync(ct);

    private static IQueryable<StoreResponse> Stores(ProjectNestDbContext db, Guid? id = null) =>
        from store in db.Stores.AsNoTracking()
        join brand in db.Brands on store.BrandId equals brand.Id
        join mall in db.Malls on store.MallId equals mall.Id
        where id == null || store.Id == id
        orderby store.StoreCode
        select new StoreResponse(store.Id, store.BrandId, brand.Name, store.MallId, mall.Name,
            store.StoreCode, store.ShopNumber, store.StoreType, store.Status, store.CreatedAt, store.UpdatedAt);
}

/// <summary>Store details and associated Brand and Mall names returned by the API.</summary>
public sealed record StoreResponse(
    Guid Id,
    Guid BrandId,
    string BrandName,
    Guid MallId,
    string MallName,
    string StoreCode,
    string ShopNumber,
    StoreType? StoreType,
    StoreStatus Status,
    DateTime CreatedAt,
    DateTime UpdatedAt);

/// <summary>Request data for creating a Store.</summary>
public sealed record CreateStoreRequest(
    Guid BrandId,
    Guid MallId,
    string ShopNumber,
    StoreType StoreType,
    StoreStatus? Status = null);

public sealed record StoreStatusRequest(StoreStatus Status);
public sealed record UpdateStoreIdentityRequest(string ShopNumber, StoreType StoreType);

public sealed record CreatedStoreResponse(
    Guid Id, Guid BrandId, Guid MallId, string StoreCode, string ShopNumber,
    StoreType StoreType, StoreStatus Status, DateTime CreatedAt, DateTime UpdatedAt);
