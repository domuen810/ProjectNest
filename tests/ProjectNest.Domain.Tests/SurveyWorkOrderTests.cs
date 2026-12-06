using ProjectNest.Domain.Surveys;
using ProjectNest.Domain.Files;

namespace ProjectNest.Domain.Tests;

public sealed class SurveyWorkOrderTests
{
    [Fact]
    public void Visit_cannot_be_added_without_survey_personnel()
    {
        var userId = Guid.NewGuid();
        var workOrder = new SurveyWorkOrder(
            Guid.NewGuid(),
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var visit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 5));

        Assert.Throws<ArgumentException>(() => workOrder.AddVisit(visit));
        Assert.Empty(workOrder.Visits);
    }

    [Theory]
    [InlineData(SurveyWorkOrderStatus.Completed)]
    [InlineData(SurveyWorkOrderStatus.Cancelled)]
    public void Terminal_work_order_cannot_accept_another_visit(
        SurveyWorkOrderStatus terminalStatus)
    {
        var userId = Guid.NewGuid();
        var workOrder = new SurveyWorkOrder(
            Guid.NewGuid(),
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var visit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 5));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        if (terminalStatus == SurveyWorkOrderStatus.Completed)
        {
            AddVisitFiles(visit, userId);
            visit.ConfirmWithoutResult("Survey complete", userId);
        }
        workOrder.AddVisit(visit);

        if (terminalStatus == SurveyWorkOrderStatus.Completed)
        {
            workOrder.AttachFinalSurveyReport(CreateReport(userId), userId);
            workOrder.Complete(userId);
        }
        else
        {
            workOrder.Cancel(userId);
        }

        var additionalVisit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 6));
        additionalVisit.SetPersonnel([new SurveyPersonnel("Second Surveyor", "555-0101")]);

        Assert.Throws<InvalidOperationException>(() => workOrder.AddVisit(additionalVisit));
        Assert.Single(workOrder.Visits);
        Assert.Equal(terminalStatus, workOrder.Status);
    }

    [Fact]
    public void Work_order_cannot_complete_until_every_visit_is_completed()
    {
        var userId = Guid.NewGuid();
        var workOrder = new SurveyWorkOrder(
            Guid.NewGuid(),
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var visit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 5));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        workOrder.AddVisit(visit);

        Assert.Throws<InvalidOperationException>(() => workOrder.Complete(userId));

        AddVisitFiles(visit, userId);
        visit.ConfirmWithoutResult("Survey complete", userId);
        workOrder.AttachFinalSurveyReport(CreateReport(userId), userId);
        workOrder.Complete(userId);

        Assert.Equal(SurveyWorkOrderStatus.Completed, workOrder.Status);
    }

    [Fact]
    public void A_new_visit_requires_the_previous_visit_to_be_completed_or_cancelled()
    {
        var userId = Guid.NewGuid();
        var workOrder = new SurveyWorkOrder(
            Guid.NewGuid(),
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var firstVisit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 5));
        firstVisit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        workOrder.AddVisit(firstVisit);

        var secondVisit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 6), SurveyType.ReMeasurement);
        secondVisit.SetPersonnel([new SurveyPersonnel("Second Surveyor", "555-0101")]);
        Assert.Throws<InvalidOperationException>(() => workOrder.AddVisit(secondVisit));

        AddVisitFiles(firstVisit, userId);
        firstVisit.ConfirmWithoutResult("First visit complete", userId);
        workOrder.AddVisit(secondVisit);

        Assert.Equal(2, workOrder.Visits.Count);
    }

    [Fact]
    public void A_new_visit_can_be_added_after_the_previous_visit_is_cancelled()
    {
        var userId = Guid.NewGuid();
        var workOrder = new SurveyWorkOrder(
            Guid.NewGuid(),
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var firstVisit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 5));
        firstVisit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        workOrder.AddVisit(firstVisit);
        firstVisit.Cancel();

        var secondVisit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 6));
        secondVisit.SetPersonnel([new SurveyPersonnel("Second Surveyor", "555-0101")]);
        workOrder.AddVisit(secondVisit);

        Assert.Equal(2, workOrder.Visits.Count);
    }

    [Fact]
    public void A_cancelled_visit_does_not_prevent_work_order_completion()
    {
        var userId = Guid.NewGuid();
        var workOrder = new SurveyWorkOrder(
            Guid.NewGuid(),
            1,
            SurveyType.InitialSurvey,
            null,
            userId);
        var visit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 5));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        workOrder.AddVisit(visit);
        visit.Cancel();

        workOrder.AttachFinalSurveyReport(CreateReport(userId), userId);
        workOrder.Complete(userId);

        Assert.Equal(SurveyWorkOrderStatus.Completed, workOrder.Status);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Paused_work_order_resumes_to_its_previous_state(bool started)
    {
        var userId = Guid.NewGuid();
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, userId);
        if (started) order.Start(userId);
        var previousStatus = order.Status;
        order.Pause(userId);
        Assert.Equal(SurveyWorkOrderStatus.Paused, order.Status);
        order.Resume(userId);
        Assert.Equal(previousStatus, order.Status);
        Assert.Null(order.StatusBeforePause);
    }

    [Fact]
    public void Work_order_requires_a_report_before_completion()
    {
        var userId = Guid.NewGuid();
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, userId);
        var visit = new SurveyVisit(order.Id, new DateOnly(2026, 12, 5));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        order.AddVisit(visit);
        AddVisitFiles(visit, userId);
        visit.ConfirmWithoutResult("No usable result", userId);
        Assert.Throws<InvalidOperationException>(() => order.Complete(userId));
        order.AttachFinalSurveyReport(CreateReport(userId), userId);
        order.Complete(userId);
        Assert.Equal(SurveyWorkOrderStatus.Completed, order.Status);
    }

    [Fact]
    public void Cancelling_a_work_order_cancels_the_unfinished_visit()
    {
        var userId = Guid.NewGuid();
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, userId);
        var visit = new SurveyVisit(order.Id, new DateOnly(2026, 12, 5));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        order.AddVisit(visit);
        order.Cancel(userId);
        Assert.Equal(SurveyVisitStatus.Cancelled, visit.Status);
        Assert.Equal(SurveyWorkOrderStatus.Cancelled, order.Status);
    }

    [Fact]
    public void Initial_visit_is_required_and_only_cancelled_initial_can_be_replaced()
    {
        var userId = Guid.NewGuid();
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, userId);
        SurveyVisit Visit(SurveyType type)
        {
            var visit = new SurveyVisit(order.Id, new DateOnly(2026, 12, 5), type);
            visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
            return visit;
        }

        Assert.Throws<InvalidOperationException>(() => order.AddVisit(Visit(SurveyType.ReMeasurement)));
        var first = Visit(SurveyType.InitialSurvey);
        order.AddVisit(first);
        first.Cancel();
        var replacement = Visit(SurveyType.InitialSurvey);
        order.AddVisit(replacement);
        AddVisitFiles(replacement, userId);
        replacement.ConfirmWithoutResult("No usable result", userId);
        Assert.Throws<InvalidOperationException>(() => order.AddVisit(Visit(SurveyType.InitialSurvey)));
        order.AddVisit(Visit(SurveyType.FollowUpSurvey));
    }

    [Fact]
    public void Paused_work_order_cannot_accept_a_visit_or_be_completed()
    {
        var userId = Guid.NewGuid();
        var order = new SurveyWorkOrder(Guid.NewGuid(), 1, SurveyType.InitialSurvey, null, userId);
        var visit = new SurveyVisit(order.Id, new DateOnly(2026, 12, 5));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        order.Pause(userId);
        Assert.Throws<InvalidOperationException>(() => order.AddVisit(visit));
        Assert.Throws<InvalidOperationException>(() => order.Complete(userId));
        order.Resume(userId);
        order.AddVisit(visit);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void Initial_visit_confirmation_requires_a_source_file_and_visit_report(bool hasResult)
    {
        var userId = Guid.NewGuid();
        var visit = new SurveyVisit(Guid.NewGuid(), new DateOnly(2026, 12, 5));
        visit.RecordActualVisitDate(new DateOnly(2026, 12, 5));
        void Confirm()
        {
            if (hasResult) visit.ConfirmWithMeasurementResult(userId);
            else visit.ConfirmWithoutResult("No usable result", userId);
        }

        Assert.Throws<InvalidOperationException>(Confirm);
        visit.AddFile(CreateReport(userId), SurveyFileCategory.MeasurementSketch);
        Assert.Throws<InvalidOperationException>(Confirm);
        visit.AttachVisitReport(CreateReport(userId));
        Confirm();
        Assert.Equal(SurveyVisitStatus.Completed, visit.Status);
        Assert.Equal(userId, visit.ConfirmedByDesignerUserId);
    }

    [Fact]
    public void Visit_report_alone_does_not_allow_confirmation()
    {
        var userId = Guid.NewGuid();
        var visit = new SurveyVisit(Guid.NewGuid(), new DateOnly(2026, 12, 5));
        visit.AttachVisitReport(CreateReport(userId));
        Assert.Throws<InvalidOperationException>(() => visit.ConfirmWithoutResult("No result", userId));
    }

    [Theory]
    [InlineData(SurveyType.ReMeasurement, true)]
    [InlineData(SurveyType.ReMeasurement, false)]
    [InlineData(SurveyType.FollowUpSurvey, true)]
    [InlineData(SurveyType.FollowUpSurvey, false)]
    public void Later_visit_can_be_confirmed_without_files(SurveyType surveyType, bool hasResult)
    {
        var userId = Guid.NewGuid();
        var visit = new SurveyVisit(Guid.NewGuid(), new DateOnly(2026, 12, 5), surveyType);
        if (hasResult)
        {
            visit.RecordActualVisitDate(new DateOnly(2026, 12, 5));
            visit.ConfirmWithMeasurementResult(userId);
        }
        else
        {
            visit.ConfirmWithoutResult("No usable result", userId);
        }

        Assert.Equal(SurveyVisitStatus.Completed, visit.Status);
        Assert.Equal(userId, visit.ConfirmedByDesignerUserId);
        Assert.Equal(hasResult ? null : "No usable result", visit.NoResultReason);
        Assert.Empty(visit.Files);
        Assert.Null(visit.VisitReportFileId);
    }

    private static void AddVisitFiles(SurveyVisit visit, Guid userId)
    {
        visit.AddFile(CreateReport(userId), SurveyFileCategory.MeasurementSketch);
        visit.AttachVisitReport(CreateReport(userId));
    }

    private static StoredFile CreateReport(Guid userId) =>
        new("report.pdf", "application/pdf", ".pdf", 12, Guid.NewGuid().ToString("N"), userId);
}
