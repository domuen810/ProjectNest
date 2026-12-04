using ProjectNest.Domain.Projects;

namespace ProjectNest.Domain.Tests;

public class ProjectCategoryTests
{
    [Theory]
    [InlineData(ProjectNature.New, ProjectCategory.PermanentCounter, CounterType.FullIsland)]
    [InlineData(ProjectNature.Renovation, ProjectCategory.PermanentCounter, CounterType.HalfIsland)]
    [InlineData(ProjectNature.New, ProjectCategory.PermanentCounter, CounterType.CombinedCounter)]
    [InlineData(ProjectNature.Renovation, ProjectCategory.PermanentCounter, CounterType.WallCounter)]
    [InlineData(ProjectNature.New, ProjectCategory.IndependentBeautyRoom, null)]
    [InlineData(ProjectNature.Renovation, ProjectCategory.IndependentBeautyRoom, null)]
    public void Constructor_accepts_independent_nature_and_category_combinations(
        ProjectNature nature,
        ProjectCategory category,
        CounterType? counterType)
    {
        // Arrange

        // Act
        var project = ProjectTestData.Create(
            projectNature: nature,
            projectCategory: category,
            counterType: counterType);

        // Assert
        Assert.Equal(nature, project.ProjectNature);
        Assert.Equal(category, project.ProjectCategory);
        Assert.Equal(counterType, project.CounterType);
    }

    [Fact]
    public void Permanent_counter_requires_a_counter_type()
    {
        // Arrange

        // Act
        var act = () => ProjectTestData.Create(
            projectCategory: ProjectCategory.PermanentCounter);

        // Assert
        Assert.Throws<ArgumentException>(act);
    }

    [Fact]
    public void Independent_beauty_room_rejects_a_counter_type()
    {
        // Arrange

        // Act
        var act = () => ProjectTestData.Create(
            projectCategory: ProjectCategory.IndependentBeautyRoom,
            counterType: CounterType.FullIsland);

        // Assert
        Assert.Throws<ArgumentException>(act);
    }

    [Theory]
    [InlineData(CounterType.FullIsland)]
    [InlineData(CounterType.HalfIsland)]
    [InlineData(CounterType.CombinedCounter)]
    public void Integrated_beauty_room_requires_a_wall_counter(CounterType counterType)
    {
        // Arrange

        // Act
        var act = () => ProjectTestData.Create(
            projectCategory: ProjectCategory.PermanentCounter,
            counterType: counterType,
            hasIntegratedBeautyRoom: true);

        // Assert
        Assert.Throws<ArgumentException>(act);
    }

    [Fact]
    public void Independent_beauty_room_cannot_be_marked_as_integrated()
    {
        // Arrange

        // Act
        var act = () => ProjectTestData.Create(
            projectCategory: ProjectCategory.IndependentBeautyRoom,
            hasIntegratedBeautyRoom: true);

        // Assert
        Assert.Throws<ArgumentException>(act);
    }

    [Fact]
    public void Wall_counter_accepts_integrated_beauty_room()
    {
        // Arrange

        // Act
        var project = ProjectTestData.Create(
            projectCategory: ProjectCategory.PermanentCounter,
            counterType: CounterType.WallCounter,
            hasIntegratedBeautyRoom: true);

        // Assert
        Assert.True(project.HasIntegratedBeautyRoom);
    }

    [Fact]
    public void UpdateCounter_changes_counter_type_and_integrated_beauty_room()
    {
        // Arrange
        var project = ProjectTestData.Create(
            projectCategory: ProjectCategory.PermanentCounter,
            counterType: CounterType.FullIsland,
            hasIntegratedBeautyRoom: false);

        // Act
        project.UpdateCounter(
            CounterType.WallCounter,
            true,
            ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Equal(CounterType.WallCounter, project.CounterType);
        Assert.True(project.HasIntegratedBeautyRoom);
        Assert.Equal(ProjectTestData.ChangedByUserId, project.UpdatedByUserId);
    }

    [Fact]
    public void Invalid_UpdateCounter_does_not_change_existing_counter_configuration()
    {
        // Arrange
        var project = ProjectTestData.Create(
            projectCategory: ProjectCategory.PermanentCounter,
            counterType: CounterType.FullIsland,
            hasIntegratedBeautyRoom: false);

        // Act
        var act = () => project.UpdateCounter(
            CounterType.HalfIsland,
            true,
            ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Throws<ArgumentException>(act);
        Assert.Equal(CounterType.FullIsland, project.CounterType);
        Assert.False(project.HasIntegratedBeautyRoom);
        Assert.Equal(ProjectTestData.CreatedByUserId, project.UpdatedByUserId);
    }

    [Fact]
    public void Constructor_rejects_undefined_nature_category_and_counter_type_values()
    {
        // Arrange
        var invalidNature = (ProjectNature)99;
        var invalidCategory = (ProjectCategory)99;
        var invalidCounterType = (CounterType)99;

        // Act
        var invalidNatureAction = () => ProjectTestData.Create(projectNature: invalidNature);
        var invalidCategoryAction = () => ProjectTestData.Create(projectCategory: invalidCategory);
        var invalidCounterAction = () => ProjectTestData.Create(
            projectCategory: ProjectCategory.PermanentCounter,
            counterType: invalidCounterType);

        // Assert
        Assert.Throws<ArgumentException>(invalidNatureAction);
        Assert.Throws<ArgumentException>(invalidCategoryAction);
        Assert.Throws<ArgumentException>(invalidCounterAction);
    }
}
