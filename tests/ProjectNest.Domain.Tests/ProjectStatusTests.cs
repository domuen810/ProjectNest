using ProjectNest.Domain.Projects;

namespace ProjectNest.Domain.Tests;

public class ProjectStatusTests
{
    [Fact]
    public void New_project_starts_active_without_status_history()
    {
        // Arrange

        // Act
        var project = ProjectTestData.Create();

        // Assert
        Assert.Equal(ProjectStatus.Active, project.Status);
        Assert.Empty(project.StatusHistory);
    }

    [Fact]
    public void Pause_resume_and_complete_record_the_documented_status_history()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        project.Pause(ProjectTestData.ChangedByUserId, "  Awaiting confirmation  ");
        project.Resume(ProjectTestData.ChangedByUserId);
        project.Complete(ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Equal(ProjectStatus.Completed, project.Status);
        Assert.Collection(
            project.StatusHistory,
            change =>
            {
                Assert.Equal(ProjectStatus.Active, change.PreviousStatus);
                Assert.Equal(ProjectStatus.Paused, change.NewStatus);
                Assert.Equal("Awaiting confirmation", change.Reason);
                Assert.Equal(ProjectTestData.ChangedByUserId, change.ChangedByUserId);
            },
            change =>
            {
                Assert.Equal(ProjectStatus.Paused, change.PreviousStatus);
                Assert.Equal(ProjectStatus.Active, change.NewStatus);
                Assert.Null(change.Reason);
            },
            change =>
            {
                Assert.Equal(ProjectStatus.Active, change.PreviousStatus);
                Assert.Equal(ProjectStatus.Completed, change.NewStatus);
                Assert.Null(change.Reason);
            });
    }

    [Fact]
    public void Cancel_with_a_reason_records_the_status_change()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        project.Cancel(ProjectTestData.ChangedByUserId, "  Client cancelled  ");

        // Assert
        Assert.Equal(ProjectStatus.Cancelled, project.Status);
        var change = Assert.Single(project.StatusHistory);
        Assert.Equal(ProjectStatus.Active, change.PreviousStatus);
        Assert.Equal(ProjectStatus.Cancelled, change.NewStatus);
        Assert.Equal("Client cancelled", change.Reason);
        Assert.Equal(ProjectTestData.ChangedByUserId, change.ChangedByUserId);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ")]
    public void Pause_and_cancel_require_a_non_empty_reason_without_mutating_on_failure(string reason)
    {
        // Arrange
        var projectToPause = ProjectTestData.Create();
        var projectToCancel = ProjectTestData.Create();

        // Act
        var pause = () => projectToPause.Pause(ProjectTestData.ChangedByUserId, reason);
        var cancel = () => projectToCancel.Cancel(ProjectTestData.ChangedByUserId, reason);

        // Assert
        Assert.Throws<ArgumentException>(pause);
        Assert.Equal(ProjectStatus.Active, projectToPause.Status);
        Assert.Empty(projectToPause.StatusHistory);
        Assert.Equal(ProjectTestData.CreatedByUserId, projectToPause.UpdatedByUserId);

        Assert.Throws<ArgumentException>(cancel);
        Assert.Equal(ProjectStatus.Active, projectToCancel.Status);
        Assert.Empty(projectToCancel.StatusHistory);
        Assert.Equal(ProjectTestData.CreatedByUserId, projectToCancel.UpdatedByUserId);
    }

    [Fact]
    public void Status_change_with_an_empty_actor_does_not_mutate_project()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        var act = () => project.Pause(Guid.Empty, "Reason");

        // Assert
        Assert.Throws<ArgumentException>(act);
        Assert.Equal(ProjectStatus.Active, project.Status);
        Assert.Empty(project.StatusHistory);
        Assert.Equal(ProjectTestData.CreatedByUserId, project.UpdatedByUserId);
    }
}
