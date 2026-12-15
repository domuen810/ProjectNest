using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Stores;
using ProjectNest.Domain.Stores;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Stores;

public sealed class EfStoreCreationRepository(ProjectNestDbContext dbContext) : IStoreCreationRepository
{
    public Task<bool> BrandExistsAsync(Guid id, CancellationToken cancellationToken) =>
        dbContext.Brands.AnyAsync(brand => brand.Id == id, cancellationToken);

    public Task<bool> MallExistsAsync(Guid id, CancellationToken cancellationToken) =>
        dbContext.Malls.AnyAsync(mall => mall.Id == id, cancellationToken);

    public Task<long> GetNextStoreCodeNumberAsync(CancellationToken cancellationToken) =>
        dbContext.Database.SqlQueryRaw<long>("SELECT nextval('\"StoreCodeSequence\"') AS \"Value\"")
            .SingleAsync(cancellationToken);

    public Task<bool> StoreCodeExistsAsync(string code, CancellationToken cancellationToken) =>
        dbContext.Stores.AnyAsync(store => store.StoreCode == code, cancellationToken);

    public void Add(Store store) => dbContext.Stores.Add(store);

    public Task SaveChangesAsync(CancellationToken cancellationToken) =>
        dbContext.SaveChangesAsync(cancellationToken);
}
