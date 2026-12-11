using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Endpoints;

public static class StoreEndpoints
{
    public static void MapStoreEndpoints(this WebApplication app)
    {
        app.MapGet("/api/stores", async (
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
                await (
                    from store in dbContext.Stores.AsNoTracking()
                    join brand in dbContext.Brands.AsNoTracking()
                        on store.BrandId equals brand.Id
                    join mall in dbContext.Malls.AsNoTracking()
                        on store.MallId equals mall.Id
                    select new StoreResponse(
                        store.Id,
                        store.BrandId,
                        brand.Name,
                        store.MallId,
                        mall.Name,
                        store.StoreCode,
                        store.UnitNumber,
                        store.StoreType,
                        store.Status,
                        store.CreatedAt,
                        store.UpdatedAt))
                    .ToListAsync(cancellationToken))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewDirectory)
            .WithName("GetStores")
            .WithSummary("Retrieve stores")
            .WithDescription("Returns all stores with their associated Brand and Mall names.")
            .Produces<List<StoreResponse>>(StatusCodes.Status200OK);

        app.MapPost("/api/stores", async Task<Results<Created<Store>, ValidationProblem>> (
            CreateStoreRequest request,
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
        {
            Store store;
            try
            {
                store = new Store(request.BrandId, request.MallId, request.StoreCode, request.UnitNumber, request.StoreType, request.Status ?? StoreStatus.PreOpening);
            }
            catch (ArgumentException exception)
            {
                return CreateValidationProblem(
                    exception.ParamName ?? "request",
                    exception.Message);
            }

            var validationErrors = new Dictionary<string, string[]>();

            if (!await dbContext.Brands.AnyAsync(
                    brand => brand.Id == request.BrandId,
                    cancellationToken))
            {
                validationErrors["brandId"] = ["Brand does not exist."];
            }

            if (!await dbContext.Malls.AnyAsync(
                    mall => mall.Id == request.MallId,
                    cancellationToken))
            {
                validationErrors["mallId"] = ["Mall does not exist."];
            }

            if (string.IsNullOrWhiteSpace(request.StoreCode) || string.IsNullOrWhiteSpace(request.UnitNumber))
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["store"] = ["Store Code and Unit Number are required."] });
            }
            var normalizedStoreCode = request.StoreCode.Trim().ToUpperInvariant();
            if (await dbContext.Stores.AnyAsync(store => store.StoreCode == normalizedStoreCode, cancellationToken))
            {
                validationErrors["storeCode"] = ["Store Code must be globally unique."];
            }

            if (validationErrors.Count > 0)
            {
                return TypedResults.ValidationProblem(validationErrors);
            }

            dbContext.Stores.Add(store);
            await dbContext.SaveChangesAsync(cancellationToken);

            return TypedResults.Created("/api/stores", store);
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory)
            .WithName("CreateStore")
            .WithSummary("Create a store")
            .WithDescription("Creates a store for an existing brand and mall.")
            .Produces<Store>(StatusCodes.Status201Created)
            .ProducesValidationProblem();

        app.MapPut("/api/stores/{id:guid}", async Task<Results<NoContent, NotFound, ValidationProblem>> (
            Guid id,
            UpdateStoreIdentityRequest request,
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
        {
            var store = await dbContext.Stores.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);
            if (store is null) return TypedResults.NotFound();

            if (string.IsNullOrWhiteSpace(request.StoreCode) || string.IsNullOrWhiteSpace(request.UnitNumber))
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["store"] = ["Store Code and Unit Number are required."] });
            }

            var normalizedStoreCode = request.StoreCode.Trim().ToUpperInvariant();
            if (await dbContext.Stores.AnyAsync(candidate => candidate.Id != id && candidate.StoreCode == normalizedStoreCode, cancellationToken))
            {
                return TypedResults.ValidationProblem(new Dictionary<string, string[]> { ["storeCode"] = ["Store Code must be globally unique."] });
            }

            try
            {
                store.UpdateIdentityDetails(request.StoreCode, request.UnitNumber, request.StoreType);
                await dbContext.SaveChangesAsync(cancellationToken);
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
    }

    private static ValidationProblem CreateValidationProblem(string field, string message) =>
        TypedResults.ValidationProblem(new Dictionary<string, string[]>
        {
            [field] = [message]
        });
}

/// <summary>Store details and associated Brand and Mall names returned by the API.</summary>
public sealed record StoreResponse(
    Guid Id,
    Guid BrandId,
    string BrandName,
    Guid MallId,
    string MallName,
    string? StoreCode,
    string? UnitNumber,
    StoreType? StoreType,
    StoreStatus Status,
    DateTime CreatedAt,
    DateTime UpdatedAt);

/// <summary>Request data for creating a Store.</summary>
public sealed record CreateStoreRequest(
    Guid BrandId,
    Guid MallId,
    string StoreCode,
    string UnitNumber,
    StoreType StoreType,
    StoreStatus? Status = null);

public sealed record UpdateStoreIdentityRequest(string StoreCode, string UnitNumber, StoreType StoreType);
