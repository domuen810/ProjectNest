using ProjectNest.Domain.Stores;

namespace ProjectNest.Application.Stores;

public sealed class StoreCreationService(IStoreCreationRepository repository)
{
    public async Task<Store> CreateAsync(
        Guid brandId, Guid mallId, string shopNumber, StoreType storeType, StoreStatus status,
        CancellationToken cancellationToken, Guid? id = null)
    {
        var errors = new Dictionary<string, string[]>();
        var brand = await repository.GetBrandAsync(brandId, cancellationToken);
        var mall = await repository.GetMallAsync(mallId, cancellationToken);
        if (brand is null || !brand.IsActive)
            errors["brandId"] = ["Select an active Brand."];
        if (mall is null || !mall.IsActive)
            errors["mallId"] = ["Select an active Mall."];
        if (string.IsNullOrWhiteSpace(shopNumber))
            errors["shopNumber"] = ["Shop Number is required."];
        if (!Enum.IsDefined(storeType))
            errors["storeType"] = ["Invalid Store Type."];
        if (!Enum.IsDefined(status) || status == StoreStatus.Closed)
            errors["status"] = ["A Store must be created as PreOpening or Open."];
        if (errors.Count != 0)
            throw new StoreCreationValidationException(errors);

        var store = new Store(brand!, mall!, shopNumber, storeType, status, id);
        if (await repository.StoreCodeExistsAsync(store.StoreCode, cancellationToken))
            throw StoreCreationValidationException.Duplicate();
        await repository.SaveAsync(store, cancellationToken);
        return store;
    }
}

public sealed class StoreCreationValidationException(Dictionary<string, string[]> errors)
    : Exception("Store validation failed.")
{
    public Dictionary<string, string[]> Errors { get; } = errors;

    public static StoreCreationValidationException Duplicate() => new(new()
    {
        ["shopNumber"] = ["A Store with this Brand, Mall and Shop Number already exists."]
    });
}
