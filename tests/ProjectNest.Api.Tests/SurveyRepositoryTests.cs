using ProjectNest.Domain.Brands;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Files;
using ProjectNest.Application.Surveys;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Stores;
using ProjectNest.Domain.Surveys;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Infrastructure.Surveys;

namespace ProjectNest.Api.Tests;

public sealed class SurveyRepositoryTests
{
    [Fact]
    public async Task Schedule_starts_due_visits_and_keeps_paused_or_future_visits_planned()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new ProjectNestDbContext(options);
        var today = new DateOnly(2026, 12, 21);
        var planner = Guid.NewGuid();

        SurveyWorkOrder CreateOrder(DateOnly plannedDate)
        {
            var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, planner);
            var visit = new SurveyVisit(order.Id, plannedDate);
            visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
            order.AddVisit(visit);
            return order;
        }

        var due = CreateOrder(today);
        var overdue = CreateOrder(today.AddDays(-1));
        var future = CreateOrder(today.AddDays(1));
        var paused = CreateOrder(today);
        paused.Pause(planner);
        db.SurveyWorkOrders.AddRange(due, overdue, future, paused);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var version = due.Version;
        var repository = new EfSurveyRepository(db);
        await repository.StartDueVisitsAsync(today, CancellationToken.None);
        db.ChangeTracker.Clear();

        var orders = await db.SurveyWorkOrders.Include(order => order.Visits).ToDictionaryAsync(order => order.Id);
        Assert.Equal(SurveyVisitStatus.InProgress, Assert.Single(orders[due.Id].Visits).Status);
        Assert.Equal(SurveyVisitStatus.InProgress, Assert.Single(orders[overdue.Id].Visits).Status);
        Assert.Equal(SurveyVisitStatus.Planned, Assert.Single(orders[future.Id].Visits).Status);
        Assert.Equal(SurveyVisitStatus.Planned, Assert.Single(orders[paused.Id].Visits).Status);
        Assert.NotEqual(version, orders[due.Id].Version);
        Assert.Equal(planner, orders[due.Id].UpdatedByUserId);
        Assert.Null(Assert.Single(orders[due.Id].Visits).ActualVisitDate);
    }

    [Fact]
    public async Task Cancelling_a_survey_retains_its_visits_and_personnel()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new ProjectNestDbContext(options);
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, Guid.NewGuid());
        var visit = new SurveyVisit(order.Id, new DateOnly(2026, 12, 10));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        order.AddVisit(visit);
        db.SurveyWorkOrders.Add(order);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var repository = new EfSurveyRepository(db);
        var savedOrder = (await repository.GetWorkOrderForUpdateAsync(order.Id, CancellationToken.None))!;
        savedOrder.Cancel(order.CreatedByUserId);
        await repository.SaveChangesAsync(CancellationToken.None);
        db.ChangeTracker.Clear();

        var cancelled = (await repository.GetWorkOrderForUpdateAsync(order.Id, CancellationToken.None))!;
        Assert.Equal(SurveyWorkOrderStatus.Cancelled, cancelled.Status);
        var cancelledVisit = Assert.Single(cancelled.Visits);
        Assert.Equal(SurveyVisitStatus.Cancelled, cancelledVisit.Status);
        Assert.Equal("Surveyor", Assert.Single(cancelledVisit.Personnel).Name);
        Assert.False(await repository.HasNonCancelledWorkOrderAsync(order.ProjectId, CancellationToken.None));
    }

    [Fact]
    public async Task Project_options_show_the_current_designer_and_preserve_project_access()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var dbContext = new ProjectNestDbContext(options);
        var position = JobPositionCatalog.CreateEntities().Single(item => item.Code == "DESIGNER");
        var firstDesigner = new User("First Designer", "first@example.test", position);
        var currentDesigner = new User("Current Designer", "current@example.test", position);
        var mall = new Mall("Mall", "M", "City", "Address");
        var store = new Store(new Brand("Brand", "B"), mall, "1", ProjectNest.Domain.Stores.StoreType.PermanentCounter);
        var project = new Project(
            "PRJ-ASSIGNED", store.Id, ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2027, 1, 1),
            "Brand", "Mall", firstDesigner.Id, 60, 40, hasExistingCounter: false);
        var unassigned = new Project(
            "PRJ-UNASSIGNED", store.Id, ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2027, 1, 1),
            "Brand", "Mall", firstDesigner.Id, 60, 40, hasExistingCounter: false);
        project.AssignResponsibleDesigner(firstDesigner.Id, firstDesigner.Id);
        project.AssignResponsibleDesigner(currentDesigner.Id, firstDesigner.Id);
        dbContext.ProjectUsers.AddRange(firstDesigner, currentDesigner);
        dbContext.Malls.Add(mall);
        dbContext.Stores.Add(store);
        dbContext.Projects.AddRange(project, unassigned);
        await dbContext.SaveChangesAsync();
        dbContext.ChangeTracker.Clear();

        var repository = new EfSurveyRepository(dbContext);
        var all = await repository.GetProjectOptionsAsync(firstDesigner.Id, true, CancellationToken.None);
        Assert.Equal("Current Designer", all.Single(option => option.Id == project.Id).ResponsibleDesignerName);
        Assert.Null(all.Single(option => option.Id == unassigned.Id).ResponsibleDesignerName);
        var assignedOnly = await repository.GetProjectOptionsAsync(currentDesigner.Id, false, CancellationToken.None);
        Assert.Equal(project.Id, Assert.Single(assignedOnly).Id);
        Assert.Empty(await repository.GetProjectOptionsAsync(firstDesigner.Id, false, CancellationToken.None));
    }

    [Fact]
    public async Task Concurrent_visit_change_conflicts_with_work_order_pause()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        var userId = Guid.NewGuid();
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, userId);
        await using var first = new ProjectNestDbContext(options);
        first.SurveyWorkOrders.Add(order);
        await first.SaveChangesAsync();
        first.ChangeTracker.Clear();
        await using var second = new ProjectNestDbContext(options);
        var pauseOrder = await first.SurveyWorkOrders.SingleAsync();
        var staleOrder = await second.SurveyWorkOrders.SingleAsync();

        pauseOrder.Pause(userId);
        await new EfSurveyRepository(first).SaveChangesAsync(CancellationToken.None);
        staleOrder.RecordVisitChange(userId);

        await Assert.ThrowsAsync<SurveyConflictException>(() =>
            new EfSurveyRepository(second).SaveChangesAsync(CancellationToken.None));
    }

    [Theory]
    [InlineData(SurveyWorkOrderStatus.Planned)]
    [InlineData(SurveyWorkOrderStatus.InProgress)]
    [InlineData(SurveyWorkOrderStatus.Paused)]
    [InlineData(SurveyWorkOrderStatus.Completed)]
    [InlineData(SurveyWorkOrderStatus.Cancelled)]
    public async Task Project_options_report_work_order_eligibility_even_when_work_orders_are_filtered(
        SurveyWorkOrderStatus status)
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var dbContext = new ProjectNestDbContext(options);
        var userId = Guid.NewGuid();
        var mall = new Mall("Mall", "M", "City", "Address");
        var store = new Store(new Brand("Brand", "B"), mall, "2", ProjectNest.Domain.Stores.StoreType.PermanentCounter);
        var project = new Project(
            "PRJ-WITH-INITIAL", store.Id, ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2027, 1, 1),
            "Brand", "Mall", userId, 60, 40, hasExistingCounter: false);
        var otherProject = new Project(
            "PRJ-WITHOUT-INITIAL", store.Id, ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2027, 1, 1),
            "Brand", "Mall", userId, 60, 40, hasExistingCounter: false);
        var workOrder = new SurveyWorkOrder(project.Id, 1, SurveyType.InitialSurvey, null, userId);
        dbContext.Malls.Add(mall);
        dbContext.Stores.Add(store);
        dbContext.Projects.AddRange(project, otherProject);
        dbContext.SurveyWorkOrders.Add(workOrder);
        dbContext.Entry(workOrder).Property(order => order.Status).CurrentValue = status;
        await dbContext.SaveChangesAsync();
        dbContext.ChangeTracker.Clear();

        var repository = new EfSurveyRepository(dbContext);
        var service = new SurveyService(repository, new MemoryFileStorage());
        var result = await service.GetWorkspaceAsync(
            new SurveyWorkspaceFilter(null, nameof(SurveyType.FollowUpSurvey), null, null),
            userId, true, CancellationToken.None);

        Assert.Empty(result.WorkOrders);
        var unfinished = status is SurveyWorkOrderStatus.Planned or SurveyWorkOrderStatus.InProgress or SurveyWorkOrderStatus.Paused;
        Assert.Equal(unfinished, result.Projects.Single(option => option.Id == project.Id).HasUnfinishedWorkOrder);
        Assert.False(result.Projects.Single(option => option.Id == otherProject.Id).HasUnfinishedWorkOrder);
        var nonCancelled = status != SurveyWorkOrderStatus.Cancelled;
        Assert.Equal(nonCancelled, result.Projects.Single(option => option.Id == project.Id).HasNonCancelledWorkOrder);
        Assert.False(result.Projects.Single(option => option.Id == otherProject.Id).HasNonCancelledWorkOrder);
        Assert.Equal(nonCancelled, await repository.HasNonCancelledWorkOrderAsync(project.Id, CancellationToken.None));
        Assert.False(await repository.HasNonCancelledWorkOrderAsync(otherProject.Id, CancellationToken.None));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Visit_file_can_be_uploaded_downloaded_and_removed(bool isReport)
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var dbContext = new ProjectNestDbContext(options);
        var userId = Guid.NewGuid();
        var project = new Project(
            "PRJ-UPLOAD",
            Guid.NewGuid(),
            ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom,
            new DateOnly(2027, 1, 1),
            "Brand",
            "Mall",
            userId,
            60,
            40,
            hasExistingCounter: false);
        var workOrder = new SurveyWorkOrder(project.Id, 1, SurveyType.InitialSurvey, null, userId);
        var visit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 10));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        workOrder.AddVisit(visit);
        dbContext.Projects.Add(project);
        dbContext.SurveyWorkOrders.Add(workOrder);
        await dbContext.SaveChangesAsync();
        dbContext.ChangeTracker.Clear();

        var service = new SurveyService(new EfSurveyRepository(dbContext), new MemoryFileStorage());
        byte[] content = [1, 2, 3];
        using var stream = new MemoryStream(content);
        var upload = new SurveyUploadedFile("survey.pdf", "application/pdf", ".pdf", content.Length, stream);
        var result = isReport
            ? await service.UploadVisitReportAsync(workOrder.Id, visit.Id, upload, userId, true, CancellationToken.None)
            : await service.UploadVisitFileAsync(workOrder.Id, visit.Id, SurveyFileCategory.SitePhoto, upload, userId, true, CancellationToken.None);

        var visitResult = Assert.Single(result.WorkOrder.Visits);
        var file = isReport
            ? Assert.IsType<ProjectNest.Application.Projects.StoredFileTimelineView>(visitResult.VisitReportFile)
            : Assert.Single(visitResult.Files).File;
        if (!isReport)
        {
            using var secondStream = new MemoryStream(content);
            var secondUpload = new SurveyUploadedFile(
                "second.pdf", "application/pdf", ".pdf", content.Length, secondStream);
            var updated = await service.UploadVisitFileAsync(
                workOrder.Id, visit.Id, SurveyFileCategory.SurveyForm, secondUpload,
                userId, true, CancellationToken.None);
            var files = Assert.Single(updated.WorkOrder.Visits).Files;
            Assert.Equal(2, files.Count);
            Assert.Contains(files, item => item.File.Id == file.Id && item.Category == "SitePhoto");
            Assert.Contains(files, item => item.File.OriginalFileName == "second.pdf" && item.Category == "SurveyForm");
        }

        dbContext.ChangeTracker.Clear();
        var download = await service.DownloadFileAsync(file.Id, userId, true, CancellationToken.None);
        await using var downloadedContent = download.Content;
        using var downloaded = new MemoryStream();
        await downloadedContent.CopyToAsync(downloaded);

        Assert.Equal("survey.pdf", download.OriginalFileName);
        Assert.Equal(content, downloaded.ToArray());

        var updatedVisit = Assert.Single((await service.DeleteFileAsync(
            workOrder.Id, visit.Id, file.Id, userId, true, CancellationToken.None)).WorkOrder.Visits);
        Assert.Null(updatedVisit.VisitReportFile);
        Assert.DoesNotContain(updatedVisit.Files, item => item.File.Id == file.Id);
        Assert.Equal(isReport ? 0 : 1, updatedVisit.Files.Count);
        dbContext.ChangeTracker.Clear();
        await Assert.ThrowsAsync<SurveyNotFoundException>(() =>
            service.DownloadFileAsync(file.Id, userId, true, CancellationToken.None));
    }

    [Fact]
    public async Task New_visit_type_persists_and_filters_by_creation_order_not_planned_date()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new ProjectNestDbContext(options);
        var userId = Guid.NewGuid();
        var project = new Project("PRJ-TYPE", Guid.NewGuid(), ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom, new DateOnly(2027, 1, 1),
            "Brand", "Mall", userId, 60, 40, hasExistingCounter: false);
        var order = new SurveyWorkOrder(project.Id, 1, SurveyType.InitialSurvey, null, userId);
        var first = new SurveyVisit(order.Id, new DateOnly(2026, 12, 20));
        first.SetPersonnel([new SurveyPersonnel("First", "555-0100")]);
        order.AddVisit(first);
        db.Projects.Add(project);
        db.SurveyWorkOrders.Add(order);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();

        var repository = new EfSurveyRepository(db);
        var service = new SurveyService(repository, new MemoryFileStorage());
        await service.CreateVisitAsync(order.Id, "FollowUpSurvey", new DateOnly(2026, 12, 10),
            [new SurveyPersonnelInput("Second", "555-0101")], userId, true, CancellationToken.None);
        db.ChangeTracker.Clear();
        Assert.Equal(SurveyType.FollowUpSurvey, (await db.SurveyWorkOrders.SingleAsync()).SurveyType);
        var results = await repository.GetWorkOrdersAsync(project.Id, SurveyType.FollowUpSurvey,
            null, null, userId, true, CancellationToken.None);
        var result = Assert.Single(results).WorkOrder;
        Assert.Equal("FollowUpSurvey", result.SurveyType);
        Assert.Equal(["InitialSurvey", "FollowUpSurvey"], result.Visits.Select(visit => visit.SurveyType));
        Assert.All(result.Visits, visit => Assert.Equal("Planned", visit.Status));
        Assert.Single(await repository.GetWorkOrdersAsync(null, null, null,
            "SV001-PRJ-TYPE", userId, true, CancellationToken.None));
        Assert.Empty(await repository.GetWorkOrdersAsync(project.Id, SurveyType.InitialSurvey,
            null, null, userId, true, CancellationToken.None));
    }

    [Fact]
    public async Task GetWorkOrdersAsync_returns_newest_work_order_first()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var dbContext = new ProjectNestDbContext(options);
        await dbContext.Database.EnsureCreatedAsync();

        var userId = Guid.NewGuid();
        var project = new Project(
            "PRJ-SURVEY-ORDER",
            Guid.NewGuid(),
            ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom,
            new DateOnly(2027, 1, 1),
            "Brand",
            "Mall",
            userId,
            60,
            40,
            hasExistingCounter: false);
        var olderWorkOrder = new SurveyWorkOrder(
            project.Id,
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var newerWorkOrder = new SurveyWorkOrder(
            project.Id,
            2,
            SurveyType.ReMeasurement,
            null,
            userId);
        dbContext.Entry(olderWorkOrder).Property(workOrder => workOrder.CreatedAt).CurrentValue =
            new DateTime(2026, 12, 4, 10, 0, 0, DateTimeKind.Utc);
        dbContext.Entry(newerWorkOrder).Property(workOrder => workOrder.CreatedAt).CurrentValue =
            new DateTime(2026, 12, 5, 10, 0, 0, DateTimeKind.Utc);
        dbContext.Projects.Add(project);
        dbContext.SurveyWorkOrders.AddRange(olderWorkOrder, newerWorkOrder);
        await dbContext.SaveChangesAsync();

        var repository = new EfSurveyRepository(dbContext);
        var results = await repository.GetWorkOrdersAsync(
            project.Id,
            surveyType: null,
            status: null,
            search: null,
            userId,
            canManageAllProjects: true,
            CancellationToken.None);

        Assert.Equal(
            [newerWorkOrder.Id, olderWorkOrder.Id],
            results.Select(result => result.WorkOrder.Id));
    }

    private sealed class MemoryFileStorage : IStoredFileStorage
    {
        private readonly Dictionary<string, byte[]> files = [];

        public async Task StoreAsync(string storageKey, Stream content, CancellationToken cancellationToken)
        {
            using var buffer = new MemoryStream();
            await content.CopyToAsync(buffer, cancellationToken);
            files.Add(storageKey, buffer.ToArray());
        }

        public Task<Stream> OpenReadAsync(string storageKey, CancellationToken cancellationToken) =>
            Task.FromResult<Stream>(new MemoryStream(files[storageKey]));

        public Task DeleteAsync(string storageKey, CancellationToken cancellationToken)
        {
            files.Remove(storageKey);
            return Task.CompletedTask;
        }
    }
}
