using ProjectNest.Application.Stores;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Stores;

namespace ProjectNest.Api.Tests;

public sealed class StoreCreationServiceTests
{
    [Fact]
    public async Task CreationSkipsExistingCodesAndKeepsCodeWhenStoreDetailsChange()
    {
        var repository = new FakeRepository { Sequence = 0 };
        repository.Codes.Add("ST-000001");
        var service = new StoreCreationService(repository);

        var store = await service.CreateAsync(Guid.NewGuid(), Guid.NewGuid(), " A-1 ",
            StoreType.PermanentCounter, StoreStatus.PreOpening, CancellationToken.None);
        store.UpdateIdentityDetails("B-2", StoreType.IndependentBeautyRoom);

        Assert.Equal("ST-000002", store.StoreCode);
        Assert.Equal("B-2", store.ShopNumber);
        Assert.Same(store, repository.Added);
    }

    [Fact]
    public async Task CreationDoesNotTruncateCodesBeyondSixDigits()
    {
        var repository = new FakeRepository { Sequence = 999999 };
        var service = new StoreCreationService(repository);
        var store = await service.CreateAsync(Guid.NewGuid(), Guid.NewGuid(), "1",
            StoreType.PermanentCounter, StoreStatus.PreOpening, CancellationToken.None);
        Assert.Equal("ST-1000000", store.StoreCode);
    }

    [Fact]
    public async Task InvalidInputDoesNotConsumeASequenceNumber()
    {
        var repository = new FakeRepository();
        var service = new StoreCreationService(repository);
        var error = await Assert.ThrowsAsync<StoreCreationValidationException>(() =>
            service.CreateAsync(Guid.NewGuid(), Guid.NewGuid(), " ",
                StoreType.PermanentCounter, StoreStatus.PreOpening, CancellationToken.None));
        Assert.Contains("shopNumber", error.Errors.Keys);
        Assert.Equal(0, repository.Sequence);
    }

    [Fact]
    public void ProjectRetainsCopiedShopNumberAfterStoreChanges()
    {
        var store = new Store(Guid.NewGuid(), Guid.NewGuid(), "ST-000001", "A-1", StoreType.PermanentCounter);
        var project = new Project("ST-000001-001", store.Id, ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2026, 1, 1),
            "Brand", "Mall", Guid.NewGuid(), 50m, 50m, hasExistingCounter: false,
            shopNumber: store.ShopNumber);
        store.UpdateIdentityDetails("B-2", StoreType.PermanentCounter);
        Assert.Equal("A-1", project.ShopNumber);
    }

    private sealed class FakeRepository : IStoreCreationRepository
    {
        public long Sequence { get; set; }
        public HashSet<string> Codes { get; } = [];
        public Store? Added { get; private set; }
        public Task<bool> BrandExistsAsync(Guid id, CancellationToken token) => Task.FromResult(true);
        public Task<bool> MallExistsAsync(Guid id, CancellationToken token) => Task.FromResult(true);
        public Task<long> GetNextStoreCodeNumberAsync(CancellationToken token) => Task.FromResult(++Sequence);
        public Task<bool> StoreCodeExistsAsync(string code, CancellationToken token) => Task.FromResult(Codes.Contains(code));
        public void Add(Store store) => Added = store;
        public Task SaveChangesAsync(CancellationToken token) => Task.CompletedTask;
    }
}
