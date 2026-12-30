using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Contacts;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Stores;
using ProjectNest.Domain.Surveys;
using ProjectNest.Infrastructure.Identity;

namespace ProjectNest.Infrastructure.Persistence;

public class ProjectNestDbContext : IdentityDbContext<ApplicationUser, ApplicationRole, Guid>
{
    public DbSet<Brand> Brands => Set<Brand>();
    public DbSet<Mall> Malls => Set<Mall>();
    public DbSet<Store> Stores => Set<Store>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<ProjectAssignment> ProjectAssignments => Set<ProjectAssignment>();
    public DbSet<ProjectStageAssignment> ProjectStageAssignments => Set<ProjectStageAssignment>();
    public DbSet<ProjectStatusChange> ProjectStatusChanges => Set<ProjectStatusChange>();
    public DbSet<SavedContact> SavedContacts => Set<SavedContact>();
    public DbSet<SurveyWorkOrder> SurveyWorkOrders => Set<SurveyWorkOrder>();
    public DbSet<SurveyVisit> SurveyVisits => Set<SurveyVisit>();
    public DbSet<SurveyVisitFile> SurveyVisitFiles => Set<SurveyVisitFile>();
    public DbSet<DrawingRevision> DrawingRevisions => Set<DrawingRevision>();
    public DbSet<DesignApproval> DesignApprovals => Set<DesignApproval>();
    public DbSet<DrawingRevisionFile> DrawingRevisionFiles => Set<DrawingRevisionFile>();
    public DbSet<ProductionOrder> ProductionOrders => Set<ProductionOrder>();
    public DbSet<ProductionDrawingAdoption> ProductionDrawingAdoptions => Set<ProductionDrawingAdoption>();
    public DbSet<Workshop> Workshops => Set<Workshop>();
    public DbSet<ProductionStageProgress> ProductionStageProgresses => Set<ProductionStageProgress>();
    public DbSet<ProductionProgressHistory> ProductionProgressHistories => Set<ProductionProgressHistory>();
    public DbSet<ProductionWorkshopEvent> ProductionWorkshopEvents => Set<ProductionWorkshopEvent>();
    public DbSet<ProductionWorkshopPhoto> ProductionWorkshopPhotos => Set<ProductionWorkshopPhoto>();
    public DbSet<ProductionMilestone> ProductionMilestones => Set<ProductionMilestone>();
    public DbSet<ReworkRecord> ReworkRecords => Set<ReworkRecord>();
    public DbSet<User> ProjectUsers => Set<User>();
    public DbSet<SystemRole> SystemRoles => Set<SystemRole>();
    public DbSet<JobPosition> JobPositions => Set<JobPosition>();
    public DbSet<DirectoryFile> DirectoryFiles => Set<DirectoryFile>();
    public DbSet<StoredFile> StoredFiles => Set<StoredFile>();

    public ProjectNestDbContext(DbContextOptions<ProjectNestDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.HasSequence<int>("SurveyWorkOrderNumbers");
        modelBuilder.SharedTypeEntity<Dictionary<string, object>>("ProjectNumberCounters", counter =>
        {
            counter.IndexerProperty<Guid>("BrandId");
            counter.IndexerProperty<Guid>("MallId");
            counter.IndexerProperty<int>("Year");
            counter.IndexerProperty<long>("LastValue");
            counter.HasKey("BrandId", "MallId", "Year");
            counter.HasOne<Brand>().WithMany().HasForeignKey("BrandId").OnDelete(DeleteBehavior.Restrict);
            counter.HasOne<Mall>().WithMany().HasForeignKey("MallId").OnDelete(DeleteBehavior.Restrict);
        });
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ProjectNestDbContext).Assembly);
    }
}
