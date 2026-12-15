using System.Globalization;
using ProjectNest.Domain.Stores;

namespace ProjectNest.Application.Stores;

public sealed class StoreCreationService(IStoreCreationRepository repository)
{
    public async Task<Store> CreateAsync(
        Guid brandId,
        Guid mallId,
        string shopNumber,
        StoreType storeType,
        StoreStatus status,
        CancellationToken cancellationToken,
        Guid? id = null)
    {
        var errors = new Dictionary<string, string[]>();
        if (!await repository.BrandExistsAsync(brandId, cancellationToken))
            errors["brandId"] = ["Brand does not exist."];
        if (!await repository.MallExistsAsync(mallId, cancellationToken))
            errors["mallId"] = ["Mall does not exist."];
        if (string.IsNullOrWhiteSpace(shopNumber))
            errors["shopNumber"] = ["Shop Number is required."];
        if (!Enum.IsDefined(storeType))
            errors["storeType"] = ["Invalid Store Type."];
        if (!Enum.IsDefined(status) || status == StoreStatus.Closed)
            errors["status"] = ["A Store must be created as PreOpening or Open."];
        if (errors.Count != 0)
            throw new StoreCreationValidationException(errors);

        string code;
        do
        {
            var number = await repository.GetNextStoreCodeNumberAsync(cancellationToken);
            code = $"ST-{number.ToString("D6", CultureInfo.InvariantCulture)}";
        }
        while (await repository.StoreCodeExistsAsync(code, cancellationToken));
        var store = new Store(brandId, mallId, code, shopNumber, storeType, status, id);
        repository.Add(store);
        await repository.SaveChangesAsync(cancellationToken);
        return store;
    }
}

public sealed class StoreCreationValidationException(Dictionary<string, string[]> errors)
    : Exception("Store validation failed.")
{
    public Dictionary<string, string[]> Errors { get; } = errors;
}
