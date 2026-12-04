using ProjectNest.Domain.Projects;

namespace ProjectNest.Domain.Tests;

public class ProjectPaymentSharesTests
{
    [Theory]
    [InlineData(0, 100)]
    [InlineData(100, 0)]
    [InlineData(65, 35)]
    public void Constructor_accepts_payment_shares_that_total_100(int brandShare, int mallShare)
    {
        // Arrange

        // Act
        var project = ProjectTestData.Create(
            brandPaymentPercentage: brandShare,
            mallPaymentPercentage: mallShare);

        // Assert
        Assert.Equal(brandShare, project.BrandPaymentPercentage);
        Assert.Equal(mallShare, project.MallPaymentPercentage);
    }

    [Theory]
    [InlineData(101, 0)]
    [InlineData(-1, 100)]
    [InlineData(0, 101)]
    [InlineData(100, -1)]
    [InlineData(40, 59)]
    [InlineData(40, 61)]
    public void Constructor_rejects_out_of_range_or_non_total_payment_shares(int brandShare, int mallShare)
    {
        // Arrange

        // Act
        var act = () => ProjectTestData.Create(
            brandPaymentPercentage: brandShare,
            mallPaymentPercentage: mallShare);

        // Assert
        Assert.Throws<ArgumentException>(act);
    }

    [Fact]
    public void UpdatePaymentShares_accepts_decimal_shares_that_total_100()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        project.UpdatePaymentShares(65.5m, 34.5m, ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Equal(65.5m, project.BrandPaymentPercentage);
        Assert.Equal(34.5m, project.MallPaymentPercentage);
        Assert.Equal(ProjectTestData.ChangedByUserId, project.UpdatedByUserId);
    }

    [Theory]
    [InlineData(101, 0)]
    [InlineData(-1, 100)]
    [InlineData(0, 101)]
    [InlineData(100, -1)]
    [InlineData(100, 1)]
    [InlineData(40, 59)]
    public void Invalid_payment_share_update_does_not_change_project(int brandShare, int mallShare)
    {
        // Arrange
        var project = ProjectTestData.Create();
        var originalUpdatedAt = project.UpdatedAt;
        var originalUpdatedByUserId = project.UpdatedByUserId;

        // Act
        var act = () => project.UpdatePaymentShares(
            brandShare,
            mallShare,
            ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Throws<ArgumentException>(act);
        Assert.Equal(50m, project.BrandPaymentPercentage);
        Assert.Equal(50m, project.MallPaymentPercentage);
        Assert.Equal(originalUpdatedByUserId, project.UpdatedByUserId);
        Assert.Equal(originalUpdatedAt, project.UpdatedAt);
    }
}
