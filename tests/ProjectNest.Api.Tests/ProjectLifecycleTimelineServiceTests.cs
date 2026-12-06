using ProjectNest.Application.Projects;

namespace ProjectNest.Api.Tests;

public sealed class ProjectLifecycleTimelineServiceTests
{
    [Fact]
    public async Task GetAsync_ForProjectWithoutWorkflowRecords_ReturnsNotStartedStatuses()
    {
        var service = CreateService(new ProjectLifecycleTimelineSnapshot(
            DateTime.UtcNow,
            null,
            [],
            [],
            []));

        var result = await service.GetAsync(
            Guid.NewGuid(),
            Guid.NewGuid(),
            canViewUnassignedProjects: true,
            CancellationToken.None);

        var timeline = result.Timeline;
        Assert.Equal(ProjectLifecycleTimelineQueryStatus.Success, result.Status);
        Assert.NotNull(timeline);
        Assert.Equal(ProjectLifecycleStageStatus.NotStarted, timeline.SurveyStatus);
        Assert.Equal(ProjectLifecycleStageStatus.NotStarted, timeline.DesignStatus);
        Assert.Equal(ProjectLifecycleStageStatus.NotStarted, timeline.ProductionStatus);
    }

    [Fact]
    public async Task GetAsync_DerivesStatusesFromPersistedWorkAndPreservesFileMetadata()
    {
        var file = new StoredFileTimelineView(
            Guid.NewGuid(),
            "survey-pack.pdf",
            "application/pdf",
            1024,
            DateTime.UtcNow);
        var visit = new SurveyVisitTimelineView(
            Guid.NewGuid(),
            "Completed",
            new DateOnly(2026, 12, 1),
            new DateOnly(2026, 12, 1),
            DateTime.UtcNow,
            DateTime.UtcNow,
            null,
            null,
            null,
            null,
            null,
            [],
            [new SurveyVisitFileTimelineView("SurveyForm", file)],
            null,
            "InitialSurvey");
        var workOrders = new[]
        {
            SurveyOrder("Completed", [visit]),
            SurveyOrder("Planned", [])
        };
        var revisions = new[]
        {
            DrawingRevision("InitialDesign"),
            DrawingRevision("ProductionOrder")
        };
        var productionOrders = new[]
        {
            ProductionOrder("InProduction", WorkshopProgress("Blocked"))
        };
        var service = CreateService(new ProjectLifecycleTimelineSnapshot(
            DateTime.UtcNow,
            "Assigned Designer",
            workOrders,
            revisions,
            productionOrders));

        var result = await service.GetAsync(
            Guid.NewGuid(),
            Guid.NewGuid(),
            canViewUnassignedProjects: true,
            CancellationToken.None);

        var timeline = result.Timeline;
        Assert.Equal(ProjectLifecycleTimelineQueryStatus.Success, result.Status);
        Assert.NotNull(timeline);
        Assert.Equal(ProjectLifecycleStageStatus.InProgress, timeline.SurveyStatus);
        Assert.Equal(ProjectLifecycleStageStatus.Completed, timeline.DesignStatus);
        Assert.Equal(ProjectLifecycleStageStatus.Blocked, timeline.ProductionStatus);
        Assert.Equal("Assigned Designer", timeline.ResponsibleDesignerName);
        Assert.Equal(
            file,
            Assert.Single(timeline.SurveyWorkOrders[0].Visits).Files.Single().File);
    }

    [Fact]
    public async Task GetAsync_ReportsCompletedStagesAndIgnoresCancelledWork()
    {
        var service = CreateService(new ProjectLifecycleTimelineSnapshot(
            DateTime.UtcNow,
            null,
            [SurveyOrder("Completed", []), SurveyOrder("Cancelled", [])],
            [DrawingRevision("MallSigned")],
            [ProductionOrder("Completed", WorkshopProgress("Completed"))]));

        var result = await service.GetAsync(
            Guid.NewGuid(),
            Guid.NewGuid(),
            canViewUnassignedProjects: true,
            CancellationToken.None);

        var timeline = result.Timeline;
        Assert.Equal(ProjectLifecycleTimelineQueryStatus.Success, result.Status);
        Assert.NotNull(timeline);
        Assert.Equal(ProjectLifecycleStageStatus.Completed, timeline.SurveyStatus);
        Assert.Equal(ProjectLifecycleStageStatus.InProgress, timeline.DesignStatus);
        Assert.Equal(ProjectLifecycleStageStatus.Completed, timeline.ProductionStatus);
    }

    [Fact]
    public async Task GetAsync_ReturnsNullWhenProjectDoesNotExist()
    {
        var service = new ProjectLifecycleTimelineService(new EmptyRepository());

        var result = await service.GetAsync(
            Guid.NewGuid(),
            Guid.NewGuid(),
            canViewUnassignedProjects: true,
            CancellationToken.None);
        Assert.Equal(ProjectLifecycleTimelineQueryStatus.NotFound, result.Status);
        Assert.Null(result.Timeline);
    }

    [Fact]
    public async Task GetAsync_RequiresActiveAssignmentForStaffButAllowsManagerAccess()
    {
        var projectId = Guid.NewGuid();
        var staffId = Guid.NewGuid();
        var repository = new SnapshotRepository(
            new ProjectLifecycleTimelineSnapshot(DateTime.UtcNow, null, [], [], []),
            isAssigned: false);
        var service = new ProjectLifecycleTimelineService(repository);

        var denied = await service.GetAsync(
            projectId,
            staffId,
            canViewUnassignedProjects: false,
            CancellationToken.None);
        var managerAccess = await service.GetAsync(
            projectId,
            staffId,
            canViewUnassignedProjects: true,
            CancellationToken.None);

        Assert.Equal(ProjectLifecycleTimelineQueryStatus.Forbidden, denied.Status);
        Assert.Null(denied.Timeline);
        Assert.Equal(ProjectLifecycleTimelineQueryStatus.Success, managerAccess.Status);
        Assert.NotNull(managerAccess.Timeline);
    }

    private static ProjectLifecycleTimelineService CreateService(
        ProjectLifecycleTimelineSnapshot snapshot) =>
        new(new SnapshotRepository(snapshot));

    private static SurveyWorkOrderTimelineView SurveyOrder(
        string status,
        IReadOnlyList<SurveyVisitTimelineView> visits) =>
        new(
            Guid.NewGuid(),
            1,
            "InitialSurvey",
            status,
            null,
            DateTime.UtcNow,
            DateTime.UtcNow,
            null,
            null,
            null,
            visits);

    private static DrawingRevisionTimelineView DrawingRevision(string stage) =>
        new(
            Guid.NewGuid(),
            stage,
            "R01",
            true,
            DateTime.UtcNow,
            "FullSet",
            "ClientChange",
            null,
            null,
            null,
            []);

    private static ProductionWorkshopProgressTimelineView WorkshopProgress(string status) =>
        new("Carpentry", status, DateTime.UtcNow, "Factory User");

    private static ProductionOrderTimelineView ProductionOrder(
        string status,
        ProductionWorkshopProgressTimelineView workshopProgress) =>
        new(
            Guid.NewGuid(),
            "PO-01",
            "Project scope",
            status,
            DateTime.UtcNow,
            DateTime.UtcNow,
            "R01",
            [workshopProgress]);

    private sealed class SnapshotRepository(
        ProjectLifecycleTimelineSnapshot snapshot,
        bool isAssigned = true)
        : IProjectLifecycleTimelineRepository
    {
        public Task<bool> HasActiveAssignmentAsync(
            Guid projectId,
            Guid userId,
            CancellationToken cancellationToken) =>
            Task.FromResult(isAssigned);

        public Task<ProjectLifecycleTimelineSnapshot?> GetAsync(
            Guid projectId,
            CancellationToken cancellationToken) =>
            Task.FromResult<ProjectLifecycleTimelineSnapshot?>(snapshot);
    }

    private sealed class EmptyRepository : IProjectLifecycleTimelineRepository
    {
        public Task<bool> HasActiveAssignmentAsync(
            Guid projectId,
            Guid userId,
            CancellationToken cancellationToken) =>
            Task.FromResult(true);

        public Task<ProjectLifecycleTimelineSnapshot?> GetAsync(
            Guid projectId,
            CancellationToken cancellationToken) =>
            Task.FromResult<ProjectLifecycleTimelineSnapshot?>(null);
    }
}
