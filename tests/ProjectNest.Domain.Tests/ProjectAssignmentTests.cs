using ProjectNest.Domain.Projects;

namespace ProjectNest.Domain.Tests;

public class ProjectAssignmentTests
{
    [Fact]
    public void Project_can_be_created_without_a_designer_or_assignment_history()
    {
        // Arrange

        // Act
        var project = ProjectTestData.Create();

        // Assert
        Assert.Null(project.ResponsibleDesignerId);
        Assert.Empty(project.ResponsibleDesignerAssignmentHistory);
    }

    [Fact]
    public void Project_created_with_a_designer_records_the_initial_assignment()
    {
        // Arrange

        // Act
        var project = ProjectTestData.Create(
            responsibleDesignerId: ProjectTestData.FirstDesignerUserId);

        // Assert
        var assignment = Assert.Single(project.ResponsibleDesignerAssignmentHistory);
        Assert.Equal(ProjectTestData.FirstDesignerUserId, project.ResponsibleDesignerId);
        Assert.Equal(ProjectTestData.FirstDesignerUserId, assignment.DesignerUserId);
        Assert.Equal(ProjectTestData.CreatedByUserId, assignment.AssignedByUserId);
        Assert.Equal(project.CreatedAt, assignment.AssignedAt);
        Assert.Null(assignment.EndedAt);
    }

    [Fact]
    public void First_assignment_and_reassignment_preserve_assignment_history()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        project.AssignResponsibleDesigner(
            ProjectTestData.FirstDesignerUserId,
            ProjectTestData.ChangedByUserId);
        var originalAssignment = Assert.Single(project.ResponsibleDesignerAssignmentHistory);

        project.AssignResponsibleDesigner(
            ProjectTestData.SecondDesignerUserId,
            ProjectTestData.CreatedByUserId);

        // Assert
        var history = project.ResponsibleDesignerAssignmentHistory;
        Assert.Equal(2, history.Count);
        Assert.Equal(ProjectTestData.SecondDesignerUserId, project.ResponsibleDesignerId);

        Assert.NotNull(originalAssignment.EndedAt);

        var currentAssignment = history[1];
        Assert.Equal(ProjectTestData.SecondDesignerUserId, currentAssignment.DesignerUserId);
        Assert.Equal(ProjectTestData.CreatedByUserId, currentAssignment.AssignedByUserId);
        Assert.Null(currentAssignment.EndedAt);
        Assert.Equal(originalAssignment.EndedAt, currentAssignment.AssignedAt);
    }

    [Fact]
    public void Assigning_the_current_designer_again_does_not_add_history()
    {
        // Arrange
        var project = ProjectTestData.Create(
            responsibleDesignerId: ProjectTestData.FirstDesignerUserId);
        var originalUpdatedAt = project.UpdatedAt;

        // Act
        project.AssignResponsibleDesigner(
            ProjectTestData.FirstDesignerUserId,
            ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Single(project.ResponsibleDesignerAssignmentHistory);
        Assert.Equal(ProjectTestData.FirstDesignerUserId, project.ResponsibleDesignerId);
        Assert.Equal(ProjectTestData.CreatedByUserId, project.UpdatedByUserId);
        Assert.Equal(originalUpdatedAt, project.UpdatedAt);
    }

    [Fact]
    public void Already_assigned_designer_cannot_be_cleared_with_an_empty_id()
    {
        // Arrange
        var project = ProjectTestData.Create(
            responsibleDesignerId: ProjectTestData.FirstDesignerUserId);

        // Act
        var act = () => project.AssignResponsibleDesigner(
            Guid.Empty,
            ProjectTestData.ChangedByUserId);

        // Assert
        Assert.Throws<ArgumentException>(act);
        Assert.Equal(ProjectTestData.FirstDesignerUserId, project.ResponsibleDesignerId);
        var assignment = Assert.Single(project.ResponsibleDesignerAssignmentHistory);
        Assert.Equal(ProjectTestData.FirstDesignerUserId, assignment.DesignerUserId);
        Assert.Null(assignment.EndedAt);
        Assert.Equal(ProjectTestData.CreatedByUserId, project.UpdatedByUserId);
    }

    [Fact]
    public void Empty_designer_or_assigning_user_does_not_change_assignment_state()
    {
        // Arrange
        var project = ProjectTestData.Create();

        // Act
        var emptyDesigner = () => project.AssignResponsibleDesigner(
            Guid.Empty,
            ProjectTestData.ChangedByUserId);
        var emptyAssigner = () => project.AssignResponsibleDesigner(
            ProjectTestData.FirstDesignerUserId,
            Guid.Empty);

        // Assert
        Assert.Throws<ArgumentException>(emptyDesigner);
        Assert.Throws<ArgumentException>(emptyAssigner);
        Assert.Null(project.ResponsibleDesignerId);
        Assert.Empty(project.ResponsibleDesignerAssignmentHistory);
        Assert.Equal(ProjectTestData.CreatedByUserId, project.UpdatedByUserId);
    }
}
