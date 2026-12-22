using ProjectNest.Domain.Files;
using ProjectNest.Domain.Production;

namespace ProjectNest.Domain.Tests;

public sealed class ProductionWorkflowTests
{
    [Fact]
    public void WorkshopPhotosCanBeStoredWithoutUploadMetadata()
    {
        var photo = StoredFile.CreateWithoutUploadMetadata("frame.png", "image/png", "png", 128, "photo-key");
        Assert.Null(photo.UploadedAt);
        Assert.Null(photo.UploadedById);

        var uploader = Guid.NewGuid();
        var otherFile = new StoredFile("drawing.pdf", "application/pdf", "pdf", 128, "drawing-key", uploader);
        Assert.NotNull(otherFile.UploadedAt);
        Assert.Equal(uploader, otherFile.UploadedById);
    }

    [Fact]
    public void CompletionRecordsTheActorAndReworkReopensTheWorkshop()
    {
        var owner = Guid.NewGuid();
        var replacement = Guid.NewGuid();
        var manager = Guid.NewGuid();
        var progress = new ProductionStageProgress(Guid.NewGuid(), Guid.NewGuid());

        var assignment = progress.AssignResponsibility(owner, manager);
        Assert.Equal(ProductionWorkshopEventType.ResponsibilityAssigned, assignment.Type);
        Assert.Equal(owner, assignment.AssigneeId);
        progress.Start(owner);
        Assert.Equal(progress.StatusHistory.Single().ChangedAt, progress.ActualStartedAt);
        var correctedStart = progress.ActualStartedAt!.Value.AddMinutes(-5);
        var expectedFinish = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(2);
        progress.UpdateSchedule(correctedStart, expectedFinish);
        Assert.Equal(correctedStart, progress.ActualStartedAt);
        Assert.Equal(expectedFinish, progress.ExpectedCompletionDate);
        Assert.Throws<InvalidOperationException>(() => new ProductionStageProgress(Guid.NewGuid(), Guid.NewGuid()).Complete(owner));
        progress.Complete(owner, "Checked the units");
        Assert.Equal(ProductionStageStatus.Completed, progress.Status);
        Assert.Equal(owner, progress.StatusHistory.Last().ChangedByUserId);
        Assert.Null(progress.ConfirmedAt);
        Assert.Throws<InvalidOperationException>(() => progress.UpdateSchedule(null, null));

        progress.RecordRework(ReworkReasonType.QualityIssue, owner, "Square the edge");
        Assert.Equal(ProductionStageStatus.InProgress, progress.Status);
        Assert.Null(progress.ConfirmedAt);
        Assert.Single(progress.ReworkHistory);
        Assert.Equal("Checked the units", progress.Notes);
        Assert.Equal(correctedStart, progress.ActualStartedAt);

        progress.AssignResponsibility(replacement, manager);
        progress.Complete(replacement);
        Assert.Equal(ProductionStageStatus.Completed, progress.Status);
        Assert.Equal(replacement, progress.StatusHistory.Last().ChangedByUserId);
    }

    [Fact]
    public void PackingRecordsCompletionInOneTransitionWithoutAnAssigneeOrStartTime()
    {
        var actor = Guid.NewGuid();
        var progress = new ProductionStageProgress(Guid.NewGuid(), Guid.NewGuid());

        progress.CompletePacking(actor);

        var change = Assert.Single(progress.StatusHistory);
        Assert.Equal(ProductionStageStatus.NotStarted, change.PreviousStatus);
        Assert.Equal(ProductionStageStatus.Completed, change.NewStatus);
        Assert.Equal(actor, change.ChangedByUserId);
        Assert.Equal(ProductionStageStatus.Completed, progress.Status);
        Assert.Null(progress.ActualStartedAt);
        Assert.Throws<InvalidOperationException>(() => progress.CompletePacking(actor));
    }

    [Fact]
    public void NotApplicableCanBeReversed()
    {
        var actor = Guid.NewGuid();
        var progress = new ProductionStageProgress(Guid.NewGuid(), Guid.NewGuid());
        progress.MarkNotApplicable(actor, "No glass");
        Assert.Equal(ProductionStageStatus.NotApplicable, progress.Status);
        Assert.Null(progress.ConfirmedAt);
        Assert.Throws<InvalidOperationException>(() => progress.RecordRework(ReworkReasonType.QualityIssue, actor));
        progress.MarkApplicable(actor);
        Assert.Equal(ProductionStageStatus.NotStarted, progress.Status);
        Assert.Equal(2, progress.StatusHistory.Count);
    }

    [Fact]
    public void FinalApprovalRequiresCurrentPassingInspectionAllApplicableWorkshopsCompletedAndFinalQuality()
    {
        var inspectionAt = new DateTime(2026, 12, 21, 10, 0, 0, DateTimeKind.Utc);
        var workshops = Workshop.ProductionTrades.Select(name =>
            new WorkshopReadiness(name, ProductionStageStatus.NotApplicable, inspectionAt.AddMinutes(-1))).ToArray();
        workshops[0] = workshops[0] with { Status = ProductionStageStatus.InProgress };
        Assert.False(ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Passed, inspectionAt, true).PreassemblyReady);

        workshops[0] = workshops[0] with { Status = ProductionStageStatus.Completed };
        workshops[^1] = workshops[^1] with { Status = ProductionStageStatus.NotStarted };
        var beforePacking = ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Passed, inspectionAt, true);
        Assert.True(beforePacking.PreassemblyPassed);
        Assert.False(beforePacking.CanApproveFinal);

        workshops[^1] = workshops[^1] with {
            Status = ProductionStageStatus.Completed, LastStatusChange = inspectionAt.AddMinutes(2)
        };
        Assert.False(ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Failed, inspectionAt, true).CanApproveFinal);
        Assert.False(ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Passed, inspectionAt, false).CanApproveFinal);
        Assert.True(ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Passed, inspectionAt, true).CanApproveFinal);

        workshops[0] = workshops[0] with { LastStatusChange = inspectionAt.AddMinutes(3) };
        Assert.False(ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Passed, inspectionAt, true).PreassemblyPassed);
        Assert.True(ProductionReadiness.Evaluate(workshops, ProductionMilestoneOutcome.Passed, inspectionAt.AddMinutes(4), true).CanApproveFinal);
    }
}
