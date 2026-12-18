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
    public async Task<string> RunAsync(string directory)
    {
        const string orderNumber = "DEV-ODC165-01";
        await using var tx = await db.Database.BeginTransactionAsync();
        await db.Database.ExecuteSqlRawAsync("SELECT pg_advisory_xact_lock(2673401)");
        var existing = await db.ProductionOrders.SingleOrDefaultAsync(o => o.OrderNumber == orderNumber);
        if (existing != null) return $"Already present: {existing.ProjectId}";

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

        var keys = new List<string>();
        async Task<StoredFile> Attach(string name, Guid actor)
        {
            var key = Guid.NewGuid().ToString("N");
            await using var input = File.OpenRead(Path.Combine(directory, name + ".pdf"));
            await storage.StoreAsync(key, input, default);
            keys.Add(key);
            var file = new StoredFile($"ODC165-{name}.pdf", "application/pdf", "pdf", input.Length, key, actor);
            db.StoredFiles.Add(file);
            return file;
        }

        try
        {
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
                    [(await Attach(stage.ToString(), designer.Id), DrawingRevisionFileRole.Drawing)],
                    summary, "Keep the perimeter clear", "Island plan");
                db.DrawingRevisions.Add(drawing);
                return drawing;
            }

            var initial = await Draw(DrawingStage.InitialDesign, "001", "Central display island");
            db.DesignApprovals.Add(new DesignApproval(initial, admin.Id));
            await Draw(DrawingStage.MallSigned, "001", "Tenancy review");
            await Draw(DrawingStage.Construction, "001", "Concealed cable access");
            var basis = await Draw(DrawingStage.ProductionOrder, "001", "Modular display runs");
            var order = new ProductionOrder(project.Id, orderNumber, "Two modular display runs", basis.Id, admin.Id);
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
            await db.SaveChangesAsync();
        }
        catch
        {
            foreach (var key in keys) await storage.DeleteAsync(key, default);
            throw;
        }
        await tx.CommitAsync();
        return $"{project.ProjectNumber} / {project.Id} / {orderNumber}";
    }
}
