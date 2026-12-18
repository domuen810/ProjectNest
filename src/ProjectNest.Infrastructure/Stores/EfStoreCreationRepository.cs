using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectNest.Application.Stores;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Stores;

public sealed class EfStoreCreationRepository(ProjectNestDbContext db) : IStoreCreationRepository
{
    // The caller owns the transaction. Keep both codes stable until the Store is saved.
    public Task<Brand?> GetBrandAsync(Guid id, CancellationToken ct) =>
        db.Brands.FromSql($"SELECT * FROM \"Brands\" WHERE \"Id\" = {id} FOR SHARE")
            .AsNoTracking().SingleOrDefaultAsync(ct);

    public Task<Mall?> GetMallAsync(Guid id, CancellationToken ct) =>
        db.Malls.FromSql($"SELECT * FROM \"Malls\" WHERE \"Id\" = {id} FOR SHARE")
            .AsNoTracking().SingleOrDefaultAsync(ct);

    public Task<bool> StoreCodeExistsAsync(string code, CancellationToken ct) =>
        db.Stores.AnyAsync(store => store.StoreCode == code, ct);

    public async Task SaveAsync(Store store, CancellationToken ct)
    {
        db.Stores.Add(store);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
               { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw StoreCreationValidationException.Duplicate();
        }
    }
}
