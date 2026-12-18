using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;

namespace ProjectNest.Application.Stores;

public interface IStoreCreationRepository
{
    Task<Brand?> GetBrandAsync(Guid id, CancellationToken cancellationToken);
    Task<Mall?> GetMallAsync(Guid id, CancellationToken cancellationToken);
    Task<bool> StoreCodeExistsAsync(string code, CancellationToken cancellationToken);
    Task SaveAsync(Store store, CancellationToken cancellationToken);
}
