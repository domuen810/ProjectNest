using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;

namespace ProjectNest.Domain.Stores;

public class Store
{
    private Store()
    {
    }

    public Guid Id { get; private set; }
    public Guid BrandId { get; private set; }
    public Guid MallId { get; private set; }
    public string StoreCode { get; private set; } = string.Empty;
    public string ShopNumber { get; private set; } = string.Empty;
    public StoreType? StoreType { get; private set; }
    public StoreStatus Status { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime UpdatedAt { get; private set; }

    // New Stores normally start in the PreOpening stage.
    // Existing Stores that are already trading can be created directly as Open.
    public Store(Brand brand, Mall mall, string shopNumber, StoreType storeType, StoreStatus status = StoreStatus.PreOpening, Guid? id = null)
    {
        ArgumentNullException.ThrowIfNull(brand);
        ArgumentNullException.ThrowIfNull(mall);

        if (!Enum.IsDefined(status) || status == StoreStatus.Closed)
        {
            throw new ArgumentException("A Store must be created as PreOpening or Open.", nameof(status));
        }
        if (id == Guid.Empty) throw new ArgumentException("Store ID is required.", nameof(id));

        Id = id ?? Guid.NewGuid();
        BrandId = brand.Id;
        MallId = mall.Id;
        UpdateIdentityDetails(brand, mall, shopNumber, storeType);
        Status = status;
        CreatedAt = DateTime.UtcNow;
        UpdatedAt = DateTime.UtcNow;
    }

    // Reopening reuses the existing Store and its history.
    public void MarkAsOpen()
    {
        if (Status is not (StoreStatus.PreOpening or StoreStatus.Closed))
        {
            throw new InvalidOperationException("Only a PreOpening or Closed Store can be opened.");
        }

        Status = StoreStatus.Open;
        UpdatedAt = DateTime.UtcNow;
    }

    public void UpdateIdentityDetails(Brand brand, Mall mall, string shopNumber, StoreType storeType)
    {
        RequireSameOwners(brand, mall);
        if (string.IsNullOrWhiteSpace(shopNumber)) throw new ArgumentException("Shop Number is required.", nameof(shopNumber));
        if (!Enum.IsDefined(storeType)) throw new ArgumentException("Invalid Store Type.", nameof(storeType));

        ShopNumber = shopNumber.Trim();
        StoreType = storeType;
        SetCode(brand, mall);
    }

    public void RefreshCode(Brand brand, Mall mall)
    {
        RequireSameOwners(brand, mall);
        SetCode(brand, mall);
    }

    private void RequireSameOwners(Brand brand, Mall mall)
    {
        if (BrandId != brand.Id || MallId != mall.Id)
            throw new ArgumentException("Create a new Store to change Brand or Mall.");
    }

    private void SetCode(Brand brand, Mall mall)
    {
        StoreCode = $"{brand.Code}-{mall.Code}-{ShopNumber.ToUpperInvariant()}";
        UpdatedAt = DateTime.UtcNow;
    }

    public void MarkAsClosed()
    {
        if (Status != StoreStatus.Open)
        {
            throw new InvalidOperationException("Only an Open Store can be marked as Closed.");
        }

        Status = StoreStatus.Closed;
        UpdatedAt = DateTime.UtcNow;
    }
}
