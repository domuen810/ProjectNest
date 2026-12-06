using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Surveys;
using ProjectNest.Infrastructure.Persistence;
using ProjectNest.Infrastructure.Projects;

namespace ProjectNest.Api.Tests;

public sealed class ProjectLifecycleTimelineRepositoryTests
{
    [Fact]
    public async Task GetAsync_ReturnsSurveyAndDrawingFilesFromTheirStoredAssociations()
    {
        var options = new DbContextOptionsBuilder<ProjectNestDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        await using var dbContext = new ProjectNestDbContext(options);
        await dbContext.Database.EnsureCreatedAsync();

        var creatorId = Guid.NewGuid();
        var project = new Project(
            "PRJ-TIMELINE",
            Guid.NewGuid(),
            ProjectNature.New,
            ProjectCategory.IndependentBeautyRoom,
            new DateOnly(2027, 1, 1),
            "Brand",
            "Mall",
            creatorId,
            60,
            40,
            hasExistingCounter: false);
        var surveyFile = CreateFile("survey-photo.jpg", creatorId);
        var drawingFile = CreateFile("initial-design.pdf", creatorId);
        var workOrder = new SurveyWorkOrder(
            project.Id,
            1,
            SurveyType.InitialSurvey,
            null,
            creatorId);
        var visit = new SurveyVisit(workOrder.Id, new DateOnly(2026, 12, 1));
        visit.SetPersonnel([new SurveyPersonnel("Surveyor", "555-0100")]);
        visit.AddFile(surveyFile, SurveyFileCategory.SitePhoto);
        workOrder.AddVisit(visit);
        var revision = new DrawingRevision(
            project.Id,
            DrawingStage.InitialDesign,
            "R01",
            DrawingChangeScope.FullSet,
            DrawingChangeReason.ClientChange,
            creatorId,
            [(drawingFile, DrawingRevisionFileRole.Drawing)]);

        dbContext.Projects.Add(project);
        dbContext.StoredFiles.AddRange(surveyFile, drawingFile);
        dbContext.SurveyWorkOrders.Add(workOrder);
        dbContext.DrawingRevisions.Add(revision);
        await dbContext.SaveChangesAsync();

        var repository = new EfProjectLifecycleTimelineRepository(dbContext);
        var timeline = await repository.GetAsync(project.Id, CancellationToken.None);

        Assert.NotNull(timeline);
        var surveyAssociation = Assert.Single(
            Assert.Single(Assert.Single(timeline.SurveyWorkOrders).Visits).Files);
        Assert.Equal("SitePhoto", surveyAssociation.Category);
        Assert.Equal("survey-photo.jpg", surveyAssociation.File.OriginalFileName);

        var drawingAssociation = Assert.Single(
            Assert.Single(timeline.DrawingRevisions).Files);
        Assert.Equal("Drawing", drawingAssociation.FileRole);
        Assert.Equal("initial-design.pdf", drawingAssociation.File.OriginalFileName);
    }

    private static StoredFile CreateFile(string fileName, Guid uploadedById) =>
        new(
            fileName,
            fileName.EndsWith(".jpg", StringComparison.Ordinal)
                ? "image/jpeg"
                : "application/pdf",
            Path.GetExtension(fileName),
            1024,
            $"storage/{Guid.NewGuid():N}",
            uploadedById);
}
