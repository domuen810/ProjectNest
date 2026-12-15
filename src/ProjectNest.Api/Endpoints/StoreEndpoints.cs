using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Domain.Identity;
using ProjectNest.Application.Stores;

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
                        store.ShopNumber,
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

        app.MapPost("/api/stores", async Task<Results<Created<CreatedStoreResponse>, ValidationProblem>> (
            CreateStoreRequest request,
            StoreCreationService storeCreation,
            CancellationToken cancellationToken) =>
        {
            try
            {
                var store = await storeCreation.CreateAsync(
                    request.BrandId, request.MallId, request.ShopNumber, request.StoreType,
                    request.Status ?? StoreStatus.PreOpening, cancellationToken);
                return TypedResults.Created("/api/stores", new CreatedStoreResponse(
                    store.Id, store.BrandId, store.MallId, store.StoreCode!, store.ShopNumber!,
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
            ProjectNestDbContext dbContext,
            CancellationToken cancellationToken) =>
        {
            var store = await dbContext.Stores.SingleOrDefaultAsync(candidate => candidate.Id == id, cancellationToken);
            if (store is null) return TypedResults.NotFound();

            try
            {
                store.UpdateIdentityDetails(request.ShopNumber, request.StoreType);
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
}

/// <summary>Store details and associated Brand and Mall names returned by the API.</summary>
public sealed record StoreResponse(
    Guid Id,
    Guid BrandId,
    string BrandName,
    Guid MallId,
    string MallName,
    string? StoreCode,
    string? ShopNumber,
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

public sealed record UpdateStoreIdentityRequest(string ShopNumber, StoreType StoreType);

public sealed record CreatedStoreResponse(
    Guid Id, Guid BrandId, Guid MallId, string StoreCode, string ShopNumber,
    StoreType StoreType, StoreStatus Status, DateTime CreatedAt, DateTime UpdatedAt);
