using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Files;
using ProjectNest.Application.Projects;
using ProjectNest.Application.Surveys;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Stores;
using ProjectNest.Domain.Surveys;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Development;

internal sealed class DevelopmentWorkflowSeed(
    ProjectNestDbContext db, IProjectNumberSequence numbers, ISurveyRepository surveys, IStoredFileStorage storage)
{
    private const string OrderNumber = "DEV-ODC165-01";
    private const string TrainingPrefix = "Development training |";

    public async Task<string> AddSurveyReviewOrderAsync()
    {
        await using var transaction = await db.Database.BeginTransactionAsync();
        var projectId = await (from order in db.ProductionOrders
                               join project in db.Projects on order.ProjectId equals project.Id
                               where order.OrderNumber == OrderNumber &&
                                   project.InitialRequirements != null && project.InitialRequirements.StartsWith(TrainingPrefix)
                               select project.Id).SingleAsync();
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Projects\" WHERE \"Id\" = {projectId} FOR UPDATE");
        const string notes = "Development training | Recheck cable access.";
        if (await db.SurveyWorkOrders.AnyAsync(order => order.ProjectId == projectId &&
                order.Status != SurveyWorkOrderStatus.Cancelled))
            return $"A non-cancelled survey already exists for {projectId}.";
        var actor = await db.ProjectUsers.SingleAsync(user => user.IsActive &&
            user.Email == "avery.north@projectnest-dev.example" &&
            user.SystemRoles.Any(role => role.Code == "ADMIN"));
        var plannedDate = DateOnly.FromDateTime(
            TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, "Pacific/Auckland")).AddDays(2);
        var survey = new SurveyWorkOrder(projectId, await surveys.GetNextSurveyNumberAsync(projectId, default),
            SurveyType.ReMeasurement, plannedDate, actor.Id, notes);
        var visit = new SurveyVisit(survey.Id, plannedDate, SurveyType.ReMeasurement);
        visit.SetPersonnel([new SurveyPersonnel("Taylor Dale", "+1-202-555-0158")]);
        survey.AddVisit(visit);
        db.SurveyWorkOrders.Add(survey);
        await db.SaveChangesAsync();
        await transaction.CommitAsync();
        return $"Created survey {survey.SurveyNumber} for {projectId}.";
    }

    public async Task<string> RunAsync(string directory)
    {
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(2673401)");
        var existing = await db.ProductionOrders.SingleOrDefaultAsync(o => o.OrderNumber == OrderNumber);
        var keys = new List<string>();
        try
        {
            var result = existing is null
                ? await CreateWorkflowAsync(directory, keys)
                : await AddMissingDrawingFilesAsync(existing.ProjectId, directory, keys);
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return result;
        }
        catch
        {
            foreach (var key in keys) await storage.DeleteAsync(key, default);
            throw;
        }
    }

    private async Task<string> CreateWorkflowAsync(string directory, List<string> keys)
    {
        var admin = await db.ProjectUsers.SingleAsync(u => u.IsActive &&
            u.Email == "avery.north@projectnest-dev.example" && u.SystemRoles.Any(r => r.Code == "ADMIN"));
        var designer = await db.ProjectUsers.SingleAsync(u => u.IsActive &&
            u.Email == "rowan.blake@projectnest-dev.example" &&
            db.JobPositions.Any(p => p.Id == u.JobPositionId && p.Code == "DESIGNER"));
        var brand = await db.Brands.SingleAsync(b => b.IsActive && b.Code == "AF");
        var mall = await db.Malls.SingleAsync(m => m.IsActive && m.Code == "ODC");
        var store = await db.Stores.SingleAsync(s => s.BrandId == brand.Id && s.MallId == mall.Id &&
            s.ShopNumber == "ODC165" && s.Status != StoreStatus.Closed && s.StoreType != null);
        var now = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeBySystemTimeZoneId(now, "Pacific/Auckland"));
        var year = ProjectNumbering.CreationYear(now);
        var sequence = await numbers.NextAsync(brand.Id, mall.Id, year, default);
        var project = new Project(ProjectNumbering.Format(brand.Code, mall.Code, year, sequence), store.Id,
            ProjectNature.New, ProjectCategory.PermanentCounter, today.AddDays(24), brand.Name, mall.Name,
            admin.Id, 70, 30, counterType: CounterType.FullIsland, hasExistingCounter: false, initialArea: 23, floor: "Ground",
            shopNumber: store.ShopNumber, initialRequirements: "Development training | Oak display island with brass trim.",
            responsibleDesignerId: designer.Id, createdAtUtc: now);
        project.Pause(admin.Id, "Awaiting tenancy access");
        project.Resume(admin.Id);
        project.ChangeOpeningDate(today.AddDays(26), admin.Id);
        project.ChangeMeasuredArea(24, admin.Id, "Verified 6 m by 4 m footprint");
        db.Projects.Add(project);
        await db.SaveChangesAsync();

        Task<StoredFile> Attach(string name, Guid actor, string extension = "pdf") =>
            AttachDocumentAsync(directory, name, extension, actor, keys);

        db.DirectoryFiles.Add(new DirectoryFile(brand.Id, null, await Attach("Brand", admin.Id)));
        db.DirectoryFiles.Add(new DirectoryFile(null, mall.Id, await Attach("Mall", admin.Id)));
        var survey = new SurveyWorkOrder(project.Id, await surveys.GetNextSurveyNumberAsync(project.Id, default),
            SurveyType.InitialSurvey, today, admin.Id, "Verify island footprint and cable access");
        var visit = new SurveyVisit(survey.Id, today);
        visit.SetPersonnel([new SurveyPersonnel("Taylor Dale", "+1-202-555-0158")]);
        survey.AddVisit(visit);
        survey.Start(admin.Id);
        visit.Start();
        visit.RecordActualVisitDate(today);
        visit.UpdateFindingsAndNotes("Clear area 6 m by 4 m", "Cable access in centre");
        visit.AddFile(await Attach("Measurement", designer.Id), SurveyFileCategory.MeasurementSketch);
        visit.ConfirmWithMeasurementResult(designer.Id);
        survey.AttachFinalSurveyReport(await Attach("Measurement", designer.Id), designer.Id);
        survey.Complete(designer.Id);
        db.SurveyWorkOrders.Add(survey);

        async Task<DrawingRevision> Draw(DrawingStage stage, string revision, string summary)
        {
            var drawing = new DrawingRevision(project.Id, stage, revision, DrawingChangeScope.FullSet,
                DrawingChangeReason.ClientChange, designer.Id,
                [(await Attach(stage.ToString(), designer.Id), DrawingRevisionFileRole.Drawing),
                 (await Attach(stage.ToString(), designer.Id, "dwg"), DrawingRevisionFileRole.Drawing)],
                summary, "Keep the perimeter clear", "Island plan");
            db.DrawingRevisions.Add(drawing);
            return drawing;
        }

        var initial = await Draw(DrawingStage.InitialDesign, "001", "Central display island");
        db.DesignApprovals.Add(new DesignApproval(initial, admin.Id));
        await Draw(DrawingStage.MallSigned, "001", "Tenancy review");
        await Draw(DrawingStage.Construction, "001", "Concealed cable access");
        var basis = await Draw(DrawingStage.ProductionOrder, "001", "Modular display runs");
        var order = new ProductionOrder(project.Id, OrderNumber, "Two modular display runs", basis.Id, admin.Id);
        order.Start(admin.Id);
        db.ProductionOrders.Add(order);
        var workshops = await db.Workshops.Where(w => w.IsActive).ToListAsync();
        if (workshops.Count == 0) throw new InvalidOperationException("Missing workshops.");
        foreach (var workshop in workshops)
        {
            var progress = new ProductionStageProgress(order.Id, workshop.Id);
            if (workshop.Name == "Carpentry")
            {
                progress.Start(admin.Id);
                progress.Complete(admin.Id);
                progress.RecordRework(ReworkReasonType.QualityIssue, admin.Id, "Align veneer seams");
            }
            if (workshop.Name == "Metal")
            {
                progress.Start(admin.Id);
                progress.Block(admin.Id);
            }
            db.ProductionStageProgresses.Add(progress);
        }
        order.RecordWorkshopChange(admin.Id);
        return $"{project.ProjectNumber} / {project.Id} / {OrderNumber}";
    }

    private async Task<string> AddMissingDrawingFilesAsync(Guid projectId, string directory, List<string> keys)
    {
        await db.Database.ExecuteSqlInterpolatedAsync($"SELECT 1 FROM \"Projects\" WHERE \"Id\" = {projectId} FOR UPDATE");
        if (!await db.Projects.AnyAsync(project => project.Id == projectId && project.InitialRequirements != null &&
                project.InitialRequirements.StartsWith(TrainingPrefix)))
            return $"Already present: {projectId}";

        var drawings = await db.DrawingRevisions.Include(revision => revision.FileAssociations)
            .ThenInclude(file => file.StoredFile)
            .Where(revision => revision.ProjectId == projectId && revision.RevisionNumber == "001").ToListAsync();
        var added = 0;
        foreach (var drawing in drawings)
        {
            var stage = drawing.DrawingStage.ToString();
            var stem = $"ODC165-{stage}";
            var hasSeedPdf = drawing.FileAssociations.Any(file =>
                string.Equals(file.StoredFile.OriginalFileName, stem + ".pdf", StringComparison.OrdinalIgnoreCase));
            var hasMatchingDwg = drawing.FileAssociations.Any(file =>
                string.Equals(file.StoredFile.OriginalFileName, stem + ".dwg", StringComparison.OrdinalIgnoreCase));
            if (!hasSeedPdf || hasMatchingDwg) continue;

            var dwg = await AttachDocumentAsync(directory, stage, "dwg", drawing.CreatedByUserId, keys);
            db.Set<DrawingRevisionFile>().Add(drawing.AddFile(dwg, DrawingRevisionFileRole.Drawing));
            added++;
        }
        return $"Already present: {projectId}. Added {added} drawing DWG files.";
    }

    private async Task<StoredFile> AttachDocumentAsync(string directory, string name, string extension,
        Guid actor, List<string> keys)
    {
        var key = Guid.NewGuid().ToString("N");
        await using var input = File.OpenRead(Path.Combine(directory, $"{name}.{extension}"));
        await storage.StoreAsync(key, input, default);
        keys.Add(key);
        var file = new StoredFile($"ODC165-{name}.{extension}",
            extension == "pdf" ? "application/pdf" : "application/octet-stream", extension, input.Length, key, actor);
        db.StoredFiles.Add(file);
        return file;
    }
}
