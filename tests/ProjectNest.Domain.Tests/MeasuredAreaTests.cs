using ProjectNest.Domain.Projects;

namespace ProjectNest.Domain.Tests;

public class MeasuredAreaTests
{
    [Fact]
    public void Changing_measured_area_records_previous_new_values_reason_and_actor()
    {
        // Arrange
        var project = ProjectTestData.Create(measuredArea: 12m);

        // Act
        project.ChangeMeasuredArea(14.5m, ProjectTestData.ChangedByUserId, "  Site re-measurement  ");

        // Assert
        Assert.Equal(14.5m, project.MeasuredArea);
        var change = Assert.Single(project.MeasuredAreaHistory);
        Assert.Equal(12m, change.PreviousValue);
        Assert.Equal(14.5m, change.NewValue);
        Assert.Equal("Site re-measurement", change.Reason);
        Assert.Equal(ProjectTestData.ChangedByUserId, change.ChangedByUserId);
        Assert.Equal(ProjectTestData.ChangedByUserId, project.UpdatedByUserId);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    public void Changing_measured_area_requires_a_reason_and_does_not_mutate_on_failure(string reason)
    {
        // Arrange
        var project = ProjectTestData.Create(measuredArea: 12m);
        var originalUpdatedAt = project.UpdatedAt;
        var originalUpdatedByUserId = project.UpdatedByUserId;

        // Act
        var act = () => project.ChangeMeasuredArea(
            14m,
            ProjectTestData.ChangedByUserId,
            reason);

        // Assert
        Assert.Throws<ArgumentException>(act);
        Assert.Equal(12m, project.MeasuredArea);
        Assert.Empty(project.MeasuredAreaHistory);
        Assert.Equal(originalUpdatedByUserId, project.UpdatedByUserId);
        Assert.Equal(originalUpdatedAt, project.UpdatedAt);
    }

    [Fact]
    public void Changing_measured_area_to_the_same_value_does_not_add_history()
    {
        // Arrange
        var project = ProjectTestData.Create(measuredArea: 12m);
        var originalUpdatedAt = project.UpdatedAt;
        var originalUpdatedByUserId = project.UpdatedByUserId;

        // Act
        project.ChangeMeasuredArea(12m, ProjectTestData.ChangedByUserId, " ");

        // Assert
        Assert.Equal(12m, project.MeasuredArea);
        Assert.Empty(project.MeasuredAreaHistory);
        Assert.Equal(originalUpdatedByUserId, project.UpdatedByUserId);
        Assert.Equal(originalUpdatedAt, project.UpdatedAt);
    }

    [Fact]
    public void Changing_measured_area_to_and_from_null_records_each_change()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        project.ChangeMeasuredArea(12m, ProjectTestData.ChangedByUserId, "Initial measurement");
        project.ChangeMeasuredArea(null, ProjectTestData.ChangedByUserId, "Measurement withdrawn");

        // Assert
        Assert.Null(project.MeasuredArea);
        Assert.Collection(
            project.MeasuredAreaHistory,
            change =>
            {
                Assert.Null(change.PreviousValue);
                Assert.Equal(12m, change.NewValue);
                Assert.Equal("Initial measurement", change.Reason);
            },
            change =>
            {
                Assert.Equal(12m, change.PreviousValue);
                Assert.Null(change.NewValue);
                Assert.Equal("Measurement withdrawn", change.Reason);
            });
    }

    [Fact]
    public void Empty_actor_does_not_change_measured_area_or_add_history()
    {
        // Arrange
        var project = ProjectTestData.Create(measuredArea: 12m);

        // Act
        var act = () => project.ChangeMeasuredArea(14m, Guid.Empty, "Reason");

        // Assert
        Assert.Throws<ArgumentException>(act);
        Assert.Equal(12m, project.MeasuredArea);
        Assert.Empty(project.MeasuredAreaHistory);
        Assert.Equal(ProjectTestData.CreatedByUserId, project.UpdatedByUserId);
    }
}
