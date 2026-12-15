using ProjectNest.Application.Stores;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Stores;

namespace ProjectNest.Api.Tests;

public sealed class StoreCreationServiceTests
{
    private readonly FakeRepository repository = new();

    private Task<Store> Create(string shopNumber) =>
        new StoreCreationService(repository).CreateAsync(repository.Brand.Id, repository.Mall.Id,
            shopNumber, StoreType.PermanentCounter, StoreStatus.PreOpening, CancellationToken.None);

    [Fact]
    public async Task CreationUsesStoredCodesAndPreservesLeadingZeroes()
    {
        var store = await Create(" 0165 ");
        Assert.Equal("AF-ODC-0165", store.StoreCode);
        Assert.Equal("0165", store.ShopNumber);
        Assert.Same(store, repository.Added);
    }

    [Fact]
    public async Task DuplicateShopIsRejected()
    {
        var original = await Create("L1-165");
        var error = await Assert.ThrowsAsync<StoreCreationValidationException>(() => Create(" L1-165 "));
        Assert.Contains("shopNumber", error.Errors.Keys);
        Assert.Same(original, repository.Added);
    }

    [Fact]
    public async Task RequiresShopNumberAndActiveOwners()
    {
        repository.Brand.Deactivate();
        repository.Mall.Deactivate();
        var error = await Assert.ThrowsAsync<StoreCreationValidationException>(() => Create(" "));
        Assert.Contains("brandId", error.Errors.Keys);
        Assert.Contains("mallId", error.Errors.Keys);
        Assert.Contains("shopNumber", error.Errors.Keys);
        Assert.Null(repository.Added);
    }

    [Fact]
    public async Task ProjectNumberAndSnapshotSurviveChangesToTheDirectory()
    {
        var store = await Create("165");
        var project = new Project("AF-ODC-2026-001", store.Id, ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2026, 1, 1),
            repository.Brand.Name, repository.Mall.Name, Guid.NewGuid(), 50m, 50m,
            hasExistingCounter: false, shopNumber: store.ShopNumber);
        store.UpdateIdentityDetails(repository.Brand, repository.Mall, " a-2 ", StoreType.PermanentCounter);
        Assert.Equal("AF-ODC-A-2", store.StoreCode);
        Assert.Equal("a-2", store.ShopNumber);
        store.MarkAsOpen();
        store.MarkAsClosed();
        store.MarkAsOpen();
        Assert.Equal(StoreStatus.Open, store.Status);
        repository.Brand.Rename("New name");
        repository.Mall.Deactivate();
        project.UpdateFloor("L2", project.CreatedByUserId);
        Assert.Equal("165", project.ShopNumber);
        Assert.Equal("Aster & Finch", project.BrandNameSnapshot);
        Assert.Equal("AF-ODC-2026-001", project.ProjectNumber);
    }

    private sealed class FakeRepository : IStoreCreationRepository
    {
        public Brand Brand { get; } = new("Aster & Finch", "af");
        public Mall Mall { get; } = new("Orchid District Central", "odc", "Eastford", "905 Orchid Boulevard");
        public Store? Added { get; private set; }
        public Task<Brand?> GetBrandAsync(Guid id, CancellationToken token) => Task.FromResult<Brand?>(Brand);
        public Task<Mall?> GetMallAsync(Guid id, CancellationToken token) => Task.FromResult<Mall?>(Mall);
        public Task<bool> StoreCodeExistsAsync(string code, CancellationToken token) => Task.FromResult(Added?.StoreCode == code);
        public Task SaveAsync(Store store, CancellationToken token)
        {
            Added = store;
            return Task.CompletedTask;
        }
    }
}
