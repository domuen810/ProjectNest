using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Malls;

namespace ProjectNest.Domain.Tests;

public sealed class DirectoryTests
{
    [Fact]
    public void BothCodesAreUppercaseAndLockedAfterReference()
    {
        var brand = new Brand(" Brand ", " af ");
        var mall = new Mall(" Mall ", " odc ", "City", "Address");
        Assert.Equal("AF", brand.Code);
        Assert.Equal("ODC", mall.Code);
        brand.ChangeCode(" ab ", false);
        mall.ChangeCode(" xy ", false);
        brand.ChangeCode("ab", true);
        mall.ChangeCode("xy", true);
        Assert.Throws<ArgumentException>(() => brand.ChangeCode("Q", true));
        Assert.Throws<ArgumentException>(() => mall.ChangeCode("Z", true));
        Assert.Equal("AB", brand.Code);
        Assert.Equal("XY", mall.Code);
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
