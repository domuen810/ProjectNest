using ProjectNest.Application.Files;
using ProjectNest.Application.Projects;
using ProjectNest.Application.Surveys;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Api.Tests;

public sealed class SurveyServiceTests
{
    [Fact]
    public async Task Delete_checks_project_access_and_persists_removal()
    {
        var repository = new FakeSurveyRepository();
        var order = new SurveyWorkOrder(repository.ProjectId, 1, SurveyType.InitialSurvey, null, repository.UserId);
        repository.Add(order);
        var service = new SurveyService(repository, new FakeStoredFileStorage());
        await Assert.ThrowsAsync<SurveyForbiddenException>(() =>
            service.DeleteWorkOrderAsync(order.Id, repository.UserId, false, CancellationToken.None));
        Assert.Equal(0, repository.SaveCount);
        await service.DeleteWorkOrderAsync(order.Id, repository.UserId, true, CancellationToken.None);
        Assert.Null(repository.WorkOrder);
        Assert.Equal(1, repository.SaveCount);
        await Assert.ThrowsAsync<SurveyNotFoundException>(() =>
            service.DeleteWorkOrderAsync(order.Id, repository.UserId, true, CancellationToken.None));
    }

    [Fact]
    public async Task Staff_cannot_create_a_work_order_for_an_unassigned_project()
    {
        var repository = new FakeSurveyRepository { HasProjectAssignment = false };
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        await Assert.ThrowsAsync<SurveyForbiddenException>(() =>
            service.CreateWorkOrderAsync(
                repository.ProjectId,
                nameof(SurveyType.InitialSurvey),
                null,
                null,
                new DateOnly(2026, 12, 10),
                [new SurveyPersonnelInput("Surveyor", "555-0100")],
                repository.UserId,
                canManageAllProjects: false,
                CancellationToken.None));

        Assert.Null(repository.AddedWorkOrder);
        Assert.Equal(0, repository.SaveCount);
    }

    [Theory]
    [InlineData(nameof(SurveyType.InitialSurvey))]
    [InlineData(nameof(SurveyType.ReMeasurement))]
    [InlineData(nameof(SurveyType.FollowUpSurvey))]
    public async Task Assigned_staff_can_create_a_work_order(string visitType)
    {
        var repository = new FakeSurveyRepository { HasProjectAssignment = true };
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        var result = await service.CreateWorkOrderAsync(
            repository.ProjectId,
            visitType,
            new DateOnly(2026, 12, 10),
            "Measure the current counter",
            new DateOnly(2026, 12, 12),
            [new SurveyPersonnelInput("Alex Surveyor", "555-0110")],
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);

        Assert.NotNull(repository.AddedWorkOrder);
        Assert.Equal(1, result.WorkOrder.SurveyNumber);
        Assert.Equal(SurveyWorkOrderStatus.Planned, repository.AddedWorkOrder.Status);
        Assert.Equal("Measure the current counter", result.WorkOrder.Notes);
        var firstVisit = Assert.Single(result.WorkOrder.Visits);
        Assert.Equal(visitType, result.WorkOrder.SurveyType);
        Assert.Equal(visitType, firstVisit.SurveyType);
        Assert.Equal(new DateOnly(2026, 12, 12), firstVisit.PlannedDate);
        var person = Assert.Single(firstVisit.Personnel);
        Assert.Equal("Alex Surveyor", person.Name);
        Assert.Equal("555-0110", person.Phone);
        Assert.Equal(1, repository.SaveCount);
    }

    [Fact]
    public async Task Project_cannot_create_a_second_unfinished_work_order()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            HasUnfinishedWorkOrder = true
        };
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        await Assert.ThrowsAsync<SurveyConflictException>(() =>
            service.CreateWorkOrderAsync(
                repository.ProjectId,
                nameof(SurveyType.InitialSurvey),
                null,
                null,
                new DateOnly(2026, 12, 10),
                [new SurveyPersonnelInput("Surveyor", "555-0100")],
                repository.UserId,
                canManageAllProjects: false,
                CancellationToken.None));

        Assert.Null(repository.AddedWorkOrder);
        Assert.Equal(0, repository.SaveCount);
    }

    [Fact]
    public async Task Survey_numbers_increase_for_each_work_order_in_the_project()
    {
        var repository = new FakeSurveyRepository { HasProjectAssignment = true };
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        var first = await service.CreateWorkOrderAsync(
            repository.ProjectId,
            nameof(SurveyType.InitialSurvey),
            null,
            null,
            new DateOnly(2026, 12, 10),
            [new SurveyPersonnelInput("Surveyor", "555-0100")],
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);
        var second = await service.CreateWorkOrderAsync(
            repository.ProjectId,
            nameof(SurveyType.ReMeasurement),
            null,
            null,
            new DateOnly(2026, 12, 12),
            [new SurveyPersonnelInput("Second Surveyor", "555-0101")],
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);

        Assert.Equal(1, first.WorkOrder.SurveyNumber);
        Assert.Equal(2, second.WorkOrder.SurveyNumber);
        Assert.Equal(2, repository.SaveCount);
    }

    [Fact]
    public async Task Work_order_creation_requires_a_first_visit_person()
    {
        var repository = new FakeSurveyRepository { HasProjectAssignment = true };
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        var exception = await Assert.ThrowsAsync<SurveyValidationException>(() =>
            service.CreateWorkOrderAsync(
                repository.ProjectId,
                nameof(SurveyType.InitialSurvey),
                null,
                null,
                new DateOnly(2026, 12, 10),
                [],
                repository.UserId,
                canManageAllProjects: false,
                CancellationToken.None));

        Assert.Contains("personnel", exception.Errors.Keys);
        Assert.Null(repository.AddedWorkOrder);
        Assert.Equal(0, repository.SaveCount);
    }

    [Fact]
    public async Task Only_the_assigned_responsible_designer_can_confirm_a_visit()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            JobPositionCode = "ENGINEER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        await Assert.ThrowsAsync<SurveyForbiddenException>(() =>
            service.ConfirmVisitAsync(
                repository.WorkOrder!.Id,
                repository.Visit!.Id,
                hasMeasurementResult: true,
                noResultReason: null,
                repository.UserId,
                canManageAllProjects: false,
                CancellationToken.None));

        Assert.Null(repository.Visit!.ConfirmedAt);
        Assert.Equal(0, repository.SaveCount);
    }

    [Fact]
    public async Task Designer_without_active_project_assignment_cannot_confirm_even_with_manage_all_access()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = false,
            JobPositionCode = "DESIGNER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        await Assert.ThrowsAsync<SurveyForbiddenException>(() =>
            service.ConfirmVisitAsync(
                repository.WorkOrder!.Id,
                repository.Visit!.Id,
                hasMeasurementResult: false,
                noResultReason: "No measurement result",
                repository.UserId,
                canManageAllProjects: true,
                CancellationToken.None));

        Assert.Null(repository.Visit!.ConfirmedAt);
        Assert.Equal(0, repository.SaveCount);
    }

    [Fact]
    public async Task Designer_can_confirm_a_visit_without_files()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            JobPositionCode = "DESIGNER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());
        await service.ConfirmVisitAsync(
            repository.WorkOrder!.Id,
            repository.Visit!.Id,
            false,
            "No usable result",
            repository.UserId,
            false,
            CancellationToken.None);

        Assert.Equal(SurveyVisitStatus.Completed, repository.Visit.Status);
        Assert.Equal(1, repository.SaveCount);
    }

    [Fact]
    public async Task Development_admin_override_allows_designer_actions()
    {
        var repository = new FakeSurveyRepository { JobPositionCode = "ENGINEER" };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        await service.ConfirmVisitAsync(repository.WorkOrder!.Id, repository.Visit!.Id,
            false, "No usable result", repository.UserId, true, CancellationToken.None, true);
        Assert.Equal(repository.UserId, repository.Visit.ConfirmedByDesignerUserId);
        Assert.Equal(SurveyVisitStatus.Completed, repository.Visit.Status);

        using var content = new MemoryStream([1, 2, 3]);
        await service.UploadFinalReportAsync(repository.WorkOrder.Id,
            new SurveyUploadedFile("report.pdf", "application/pdf", ".pdf", 3, content),
            repository.UserId, true, CancellationToken.None, true);
        await service.CompleteWorkOrderAsync(
            repository.WorkOrder.Id, repository.UserId, true, CancellationToken.None, true);
        Assert.Equal(SurveyWorkOrderStatus.Completed, repository.WorkOrder.Status);
    }

    [Fact]
    public async Task Responsible_designer_confirms_visit_without_auto_completing_work_order()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            JobPositionCode = "DESIGNER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        AddVisitFiles(repository.Visit!, repository.UserId);
        var result = await service.ConfirmVisitAsync(
            repository.WorkOrder!.Id,
            repository.Visit!.Id,
            hasMeasurementResult: false,
            noResultReason: "Mall access was unavailable",
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);

        Assert.Equal(repository.UserId, repository.Visit.ConfirmedByDesignerUserId);
        Assert.Equal("Mall access was unavailable", repository.Visit.NoResultReason);
        Assert.Equal(SurveyVisitStatus.Completed, repository.Visit.Status);
        Assert.Equal(SurveyWorkOrderStatus.InProgress, repository.WorkOrder.Status);
        Assert.Equal("Designer", result.WorkOrder.Visits.Single().ConfirmedByDesignerName);
        Assert.Equal(1, repository.SaveCount);

        repository.WorkOrder.AttachFinalSurveyReport(CreateReport(repository.UserId), repository.UserId);
        var completed = await service.CompleteWorkOrderAsync(
            repository.WorkOrder.Id,
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);

        Assert.Equal(SurveyWorkOrderStatus.Completed, repository.WorkOrder.Status);
        Assert.Equal("Completed", completed.WorkOrder.Status);
        Assert.Equal(2, repository.SaveCount);
    }

    [Fact]
    public async Task Designer_can_confirm_an_additional_visit()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            JobPositionCode = "DESIGNER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        AddVisitFiles(repository.Visit!, repository.UserId);
        await service.ConfirmVisitAsync(
            repository.WorkOrder!.Id,
            repository.Visit!.Id,
            hasMeasurementResult: false,
            noResultReason: "Initial visit complete",
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);

        Assert.Equal(SurveyWorkOrderStatus.InProgress, repository.WorkOrder!.Status);

        var secondResult = await service.CreateVisitAsync(
            repository.WorkOrder!.Id,
            nameof(SurveyType.FollowUpSurvey),
            new DateOnly(2026, 12, 12),
            [new SurveyPersonnelInput("Second Surveyor", "555-0101")],
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);
        var secondVisit = Assert.Single(secondResult.WorkOrder.Visits.Skip(1));
        Assert.Equal("InitialSurvey", secondResult.WorkOrder.Visits[0].SurveyType);
        Assert.Equal("FollowUpSurvey", secondVisit.SurveyType);
        Assert.Equal(secondVisit.SurveyType, secondResult.WorkOrder.SurveyType);

        await service.ConfirmVisitAsync(
            repository.WorkOrder.Id,
            secondVisit.Id,
            hasMeasurementResult: false,
            noResultReason: "Follow-up visit complete",
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);

        Assert.Equal(SurveyWorkOrderStatus.InProgress, repository.WorkOrder.Status);
        repository.WorkOrder.AttachFinalSurveyReport(CreateReport(repository.UserId), repository.UserId);
        var completed = await service.CompleteWorkOrderAsync(
            repository.WorkOrder.Id,
            repository.UserId,
            canManageAllProjects: false,
            CancellationToken.None);
        Assert.Equal(SurveyWorkOrderStatus.Completed, repository.WorkOrder.Status);
        Assert.Equal("Completed", completed.WorkOrder.Status);
        Assert.Equal(4, repository.SaveCount);
    }

    [Fact]
    public async Task Later_visits_can_be_planned_but_cannot_start_or_confirm_out_of_sequence()
    {
        var repository = new FakeSurveyRepository { HasProjectAssignment = true, JobPositionCode = "DESIGNER" };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());
        var order = repository.WorkOrder!;
        var first = order.Visits.Single();
        var user = repository.UserId;
        var token = CancellationToken.None;
        await service.CreateVisitAsync(
            order.Id, nameof(SurveyType.ReMeasurement), new DateOnly(2026, 12, 8),
            [new SurveyPersonnelInput("Second Surveyor", "555-0101")], user, false, token);
        var second = order.Visits[1];
        Assert.Equal(SurveyType.ReMeasurement, order.SurveyType);
        Assert.Equal(SurveyVisitStatus.Planned, second.Status);

        await Assert.ThrowsAsync<SurveyConflictException>(() =>
            service.StartVisitAsync(order.Id, second.Id, user, false, token));
        await service.StartVisitAsync(order.Id, first.Id, user, false, token);
        await Assert.ThrowsAsync<SurveyConflictException>(() =>
            service.ConfirmVisitAsync(order.Id, second.Id, false, "No access", user, false, token));
        Assert.Equal(2, repository.SaveCount);
        await service.CancelVisitAsync(order.Id, first.Id, user, false, token);
        await service.StartVisitAsync(order.Id, second.Id, user, false, token);
        Assert.Equal(SurveyVisitStatus.InProgress, second.Status);
    }

    [Fact]
    public async Task Work_order_cannot_be_completed_before_all_visits_are_confirmed()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            JobPositionCode = "DESIGNER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());

        await Assert.ThrowsAsync<SurveyValidationException>(() =>
            service.CompleteWorkOrderAsync(
                repository.WorkOrder!.Id,
                repository.UserId,
                canManageAllProjects: false,
                CancellationToken.None));

        Assert.Equal(SurveyWorkOrderStatus.Planned, repository.WorkOrder!.Status);
        Assert.Equal(0, repository.SaveCount);
    }

    [Fact]
    public async Task Completion_requires_a_report_and_only_the_responsible_designer_can_submit_it()
    {
        var repository = new FakeSurveyRepository
        {
            HasProjectAssignment = true,
            JobPositionCode = "DESIGNER"
        };
        repository.SetWorkOrderWithVisit();
        var service = new SurveyService(repository, new FakeStoredFileStorage());
        AddVisitFiles(repository.Visit!, repository.UserId);
        repository.Visit!.ConfirmWithoutResult("No usable result", repository.UserId);
        await Assert.ThrowsAsync<SurveyConflictException>(() =>
            service.CompleteWorkOrderAsync(repository.WorkOrder!.Id, repository.UserId, false, CancellationToken.None));

        using var content = new MemoryStream([1, 2, 3]);
        await service.UploadFinalReportAsync(
            repository.WorkOrder!.Id,
            new SurveyUploadedFile("report.pdf", "application/pdf", ".pdf", 3, content),
            repository.UserId, false, CancellationToken.None);
        Assert.NotNull(repository.WorkOrder.FinalSurveyReportFileId);
        Assert.NotEqual(SurveyWorkOrderStatus.Completed, repository.WorkOrder.Status);
        await service.CompleteWorkOrderAsync(repository.WorkOrder.Id, repository.UserId, false, CancellationToken.None);
        Assert.Equal(SurveyWorkOrderStatus.Completed, repository.WorkOrder.Status);

        var unassigned = new FakeSurveyRepository { HasProjectAssignment = false, JobPositionCode = "DESIGNER" };
        unassigned.SetWorkOrderWithVisit();
        var unassignedService = new SurveyService(unassigned, new FakeStoredFileStorage());
        using var otherContent = new MemoryStream([1, 2, 3]);
        await Assert.ThrowsAsync<SurveyForbiddenException>(() =>
            unassignedService.UploadFinalReportAsync(
                unassigned.WorkOrder!.Id,
                new SurveyUploadedFile("report.pdf", "application/pdf", ".pdf", 3, otherContent),
                unassigned.UserId, true, CancellationToken.None));
        Assert.Null(unassigned.WorkOrder!.FinalSurveyReportFileId);
    }

    [Fact]
    public async Task Staff_cannot_download_a_file_from_an_unassigned_project()
    {
        var repository = new FakeSurveyRepository { HasProjectAssignment = false };
        var file = new StoredFile(
            "survey.pdf",
            "application/pdf",
            ".pdf",
            12,
            Guid.NewGuid().ToString("N"),
            repository.UserId);
        repository.FileAssociations = [new SurveyFileAssociation(repository.ProjectId, file)];
        var storage = new FakeStoredFileStorage();
        var service = new SurveyService(repository, storage);

        await Assert.ThrowsAsync<SurveyForbiddenException>(() =>
            service.DownloadFileAsync(
                file.Id,
                repository.UserId,
                canManageAllProjects: false,
                CancellationToken.None));

        Assert.Equal(0, storage.OpenCount);
    }

    private static StoredFile CreateReport(Guid userId) =>
        new("report.pdf", "application/pdf", ".pdf", 12, Guid.NewGuid().ToString("N"), userId);

    private static void AddVisitFiles(SurveyVisit visit, Guid userId)
    {
        visit.AddFile(CreateReport(userId), SurveyFileCategory.MeasurementSketch);
        visit.AttachVisitReport(CreateReport(userId));
    }

    private sealed class FakeSurveyRepository : ISurveyRepository
    {
        public Guid ProjectId { get; } = Guid.NewGuid();
        public Guid UserId { get; } = Guid.NewGuid();
        public bool HasProjectAssignment { get; init; }
        public bool HasUnfinishedWorkOrder { get; init; }
        public string? JobPositionCode { get; init; }
        public SurveyWorkOrder? WorkOrder { get; private set; }
        public SurveyVisit? Visit { get; private set; }
        public SurveyWorkOrder? AddedWorkOrder { get; private set; }
        public IReadOnlyList<SurveyFileAssociation> FileAssociations { get; set; } = [];
        public int SaveCount { get; private set; }
        private int nextSurveyNumber;

        public Task<IReadOnlyList<string>> GetPersonnelNamesAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<string>>([]);

        public Task<IReadOnlyList<SurveyProjectOption>> GetProjectOptionsAsync(
            Guid userId,
            bool canManageAllProjects,
            CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<SurveyProjectOption>>([]);

        public Task<IReadOnlyList<SurveyWorkspaceRecord>> GetWorkOrdersAsync(
            Guid? projectId,
            SurveyType? surveyType,
            SurveyWorkOrderStatus? status,
            string? search,
            Guid userId,
            bool canManageAllProjects,
            CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<SurveyWorkspaceRecord>>([]);

        public Task<SurveyWorkspaceRecord?> GetWorkOrderViewAsync(
            Guid workOrderId,
            CancellationToken cancellationToken) =>
            Task.FromResult(WorkOrder is null ? null : MapWorkOrder(WorkOrder));

        public Task<SurveyWorkOrder?> GetWorkOrderForUpdateAsync(
            Guid workOrderId,
            CancellationToken cancellationToken) =>
            Task.FromResult(WorkOrder?.Id == workOrderId ? WorkOrder : null);

        public Task<bool> HasUnfinishedWorkOrderAsync(
            Guid projectId,
            CancellationToken cancellationToken) =>
            Task.FromResult(HasUnfinishedWorkOrder);

        public Task<int> GetNextSurveyNumberAsync(
            Guid projectId,
            CancellationToken cancellationToken) =>
            Task.FromResult(++nextSurveyNumber);

        public Task<bool> ProjectExistsAsync(
            Guid projectId,
            CancellationToken cancellationToken) =>
            Task.FromResult(projectId == ProjectId);

        public Task<bool> IsActiveUserAsync(
            Guid userId,
            CancellationToken cancellationToken) =>
            Task.FromResult(userId == UserId);

        public Task<bool> HasActiveProjectAssignmentAsync(
            Guid projectId,
            Guid userId,
            CancellationToken cancellationToken) =>
            Task.FromResult(HasProjectAssignment);

        public Task<string?> GetJobPositionCodeAsync(
            Guid userId,
            CancellationToken cancellationToken) =>
            Task.FromResult(JobPositionCode);

        public Task<IReadOnlyList<SurveyFileAssociation>> GetFileAssociationsAsync(
            Guid storedFileId,
            CancellationToken cancellationToken) =>
            Task.FromResult(FileAssociations);

        public void Remove(SurveyWorkOrder workOrder)
        {
            Assert.Same(WorkOrder, workOrder);
            WorkOrder = null;
        }

        public void Add(SurveyWorkOrder workOrder) => AddedWorkOrder = WorkOrder = workOrder;

        public void Add(StoredFile file)
        {
        }

        public void Add(SurveyVisitFile file)
        {
        }

        public void Add(SurveyVisit visit)
        {
        }

        public Task SaveChangesAsync(CancellationToken cancellationToken)
        {
            SaveCount++;
            return Task.CompletedTask;
        }

        public void SetWorkOrderWithVisit()
        {
            WorkOrder = new SurveyWorkOrder(
                ProjectId,
                1,
                SurveyType.InitialSurvey,
                null,
                UserId);
            Visit = new SurveyVisit(WorkOrder.Id, new DateOnly(2026, 12, 10));
            Visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
            WorkOrder.AddVisit(Visit);
        }

        private SurveyWorkspaceRecord MapWorkOrder(SurveyWorkOrder workOrder)
        {
            var visits = workOrder.Visits
                .Select(visit => new SurveyVisitTimelineView(
                    visit.Id,
                    visit.Status.ToString(),
                    visit.PlannedDate,
                    visit.ActualVisitDate,
                    visit.CreatedAt,
                    visit.UpdatedAt,
                    visit.Findings,
                    visit.NoResultReason,
                    visit.Notes,
                    visit.ConfirmedAt,
                    visit.ConfirmedByDesignerUserId.HasValue ? "Designer" : null,
                    visit.Personnel
                        .Select(person => new SurveyPersonnelTimelineView(
                            person.Name,
                            person.Phone))
                        .ToArray(),
                    [],
                    null,
                    visit.SurveyType.ToString()))
                .ToArray();
            return new SurveyWorkspaceRecord(
                ProjectId,
                "P-100",
                "Brand",
                "Mall",
                new SurveyWorkOrderTimelineView(
                    workOrder.Id,
                    workOrder.SurveyNumber,
                    workOrder.SurveyType.ToString(),
                    workOrder.Status.ToString(),
                    workOrder.PlannedSurveyDate,
                    workOrder.CreatedAt,
                    workOrder.UpdatedAt,
                    workOrder.CreatedByUserId == UserId ? "Creator" : null,
                    workOrder.Notes,
                    null,
                    visits));
        }
    }

    private sealed class FakeStoredFileStorage : IStoredFileStorage
    {
        public int OpenCount { get; private set; }

        public Task StoreAsync(
            string storageKey,
            Stream content,
            CancellationToken cancellationToken) => Task.CompletedTask;

        public Task<Stream> OpenReadAsync(
            string storageKey,
            CancellationToken cancellationToken)
        {
            OpenCount++;
            return Task.FromResult<Stream>(new MemoryStream());
        }

        public Task DeleteAsync(string storageKey, CancellationToken cancellationToken) =>
            Task.CompletedTask;
    }
}
