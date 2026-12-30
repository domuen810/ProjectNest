using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;

namespace ProjectNest.Domain.Tests;

public sealed class DirectoryTests
{
    [Fact]
    public void BrandCodeChangesRefreshStoreCodesAndReferencedMallCodesStayLocked()
    {
        var brand = new Brand(" Brand ", " af ");
        var mall = new Mall(" Mall ", " odc ", "City", "Address");
        Assert.Equal("AF", brand.Code);
        Assert.Equal("ODC", mall.Code);
        mall.ChangeCode(" xy ", false);
        var store = new Store(brand, mall, " 001-a ", StoreType.PermanentCounter, StoreStatus.Open);
        store.MarkAsClosed();
        brand.ChangeCode(" ab ");
        store.RefreshCode(brand, mall);
        mall.ChangeCode("xy", true);
        Assert.Throws<ArgumentException>(() => mall.ChangeCode("Z", true));
        Assert.Equal("AB", brand.Code);
        Assert.Equal("XY", mall.Code);
        Assert.Equal("AB-XY-001-A", store.StoreCode);
        Assert.Equal("001-a", store.ShopNumber);
        Assert.Equal(StoreStatus.Closed, store.Status);
        Assert.Equal(brand.Id, store.BrandId);
    }

    [Theory]
    [InlineData(" ", "A")]
    [InlineData("Name", " ")]
    public void BothNamesAndCodesAreRequired(string name, string code)
    {
        Assert.Throws<ArgumentException>(() => new Brand(name, code));
        Assert.Throws<ArgumentException>(() => new Mall(name, code, "City", "Address"));
    }
}
