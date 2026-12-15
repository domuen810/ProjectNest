using ProjectNest.Domain.Stores;

namespace ProjectNest.Application.Stores;

public interface IStoreCreationRepository
{
    Task<bool> BrandExistsAsync(Guid id, CancellationToken cancellationToken);
    Task<bool> MallExistsAsync(Guid id, CancellationToken cancellationToken);
    Task<long> GetNextStoreCodeNumberAsync(CancellationToken cancellationToken);
    Task<bool> StoreCodeExistsAsync(string code, CancellationToken cancellationToken);
    void Add(Store store);
    Task SaveChangesAsync(CancellationToken cancellationToken);
}
