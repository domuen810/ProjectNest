using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Identity;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Development;

internal sealed class DevelopmentWorkflowUsers(ProjectNestDbContext db, IIdentityManagementService identity)
{
    private static readonly string[] WorkshopGrants = ["production.workshop.progress"];
    private static readonly string[] InspectionGrants =
        ["production.preassembly.inspect", "production.quality.first.inspect", "production.quality.final.inspect"];

    private static readonly TestUser[] Roster =
    [
        new("Chloe Mercer", "Survey", "ENGINEER", ProjectStage.Engineering),
        new("Felix Hart", "Survey", "ENGINEER", ProjectStage.Engineering),
        new("Tessa Wynn", "Survey", "ENGINEER", ProjectStage.Engineering),
        new("Elena Park", "Design", "DESIGNER", ProjectStage.Engineering),
        new("Miles Reed", "Design", "DESIGNER", ProjectStage.Engineering),
        new("Amara Finch", "Design Manager", "DESIGN_MANAGER", ProjectStage.Engineering, ["design.approval"], true),
        new("Nina Solis", "Engineering Manager", "ENGINEER_MANAGER", ProjectStage.Engineering, Manager: true),
        new("Hugo Reyes", "Production Manager", "ENGINEER_MANAGER", ProjectStage.Factory,
            ["production.order.create", "production.workshop.assign", "production.final.approve"], true),
        new("Sasha Wells", "Quality Control", "QC_INSPECTOR", ProjectStage.QualityControl, InspectionGrants),
        new("Owen Frost", "Quality Control", "QC_INSPECTOR", ProjectStage.QualityControl, InspectionGrants),
        new("Leah Sutton", "Carpentry", "ENGINEER", ProjectStage.Factory, WorkshopGrants, DefaultOwner: true),
        new("Jonah Ash", "Carpentry", "ENGINEER", ProjectStage.Factory, WorkshopGrants),
        new("Mira Cole", "Painting", "ENGINEER", ProjectStage.Factory, WorkshopGrants, DefaultOwner: true),
        new("Isaac Ford", "Painting", "ENGINEER", ProjectStage.Factory, WorkshopGrants),
        new("Ada Voss", "Glass", "ENGINEER", ProjectStage.Factory, WorkshopGrants, DefaultOwner: true),
        new("Theo Nash", "Glass", "ENGINEER", ProjectStage.Factory, WorkshopGrants),
        new("Priya Lane", "Metal", "ENGINEER", ProjectStage.Factory, WorkshopGrants, DefaultOwner: true),
        new("Luca Hale", "Metal", "ENGINEER", ProjectStage.Factory, WorkshopGrants),
        new("Rina Sato", "Electrical", "ENGINEER", ProjectStage.Factory, WorkshopGrants, DefaultOwner: true),
        new("Evan Holt", "Electrical", "ENGINEER", ProjectStage.Factory, WorkshopGrants),
        new("Imani Price", Workshop.PackingAndShipping, "ENGINEER", ProjectStage.Factory, WorkshopGrants, DefaultOwner: true),
        new("Dylan Bell", Workshop.PackingAndShipping, "ENGINEER", ProjectStage.Factory, WorkshopGrants),
    ];

    public async Task RunAsync(string? password, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(password))
            throw new InvalidOperationException("Configure DevelopmentSeed:WorkflowUserPassword before creating workflow users.");

        var adminId = await db.ProjectUsers.Where(user => user.IsActive &&
                user.SystemRoles.Any(role => role.Code == SystemRoleCatalog.AdminCode))
            .OrderByDescending(user => user.Email == "avery.north@projectnest-dev.example")
            .ThenBy(user => user.Email).Select(user => user.Id).FirstOrDefaultAsync(ct);
        if (adminId == Guid.Empty)
            throw new InvalidOperationException("An active workspace administrator is required.");

        var accounts = new Dictionary<TestUser, Guid>();
        var created = 0;
        foreach (var spec in Roster)
        {
            var user = await db.ProjectUsers.AsNoTracking().SingleOrDefaultAsync(user => user.Email == spec.Email, ct);
            if (user is null)
            {
                var newUser = await identity.CreateUserAsync(new CreateIdentityUserCommand(
                    spec.Name, spec.Email, password, spec.Position,
                    [spec.Manager ? SystemRoleCatalog.ManagerCode : SystemRoleCatalog.StaffCode], spec.Grants), ct);
                accounts.Add(spec, newUser.Id);
                created++;
            }
            else if (user.IsActive && user.Name == spec.Name)
            {
                accounts.Add(spec, user.Id);
            }
        }

        var (assignments, owners) = await AssignTrainingProjectAsync(accounts, adminId, ct);
        Console.WriteLine($"Workflow test users: {created} created, {Roster.Length - created} existing, " +
            $"{assignments} project assignments, {owners} workshop owners added.");
        foreach (var spec in Roster)
            Console.WriteLine($"{spec.Team}\t{spec.Name}\t{spec.Email}");
    }

    private async Task<(int Assignments, int Owners)> AssignTrainingProjectAsync(
        IReadOnlyDictionary<TestUser, Guid> accounts, Guid adminId, CancellationToken ct)
    {
        var projectId = await (from trainingOrder in db.ProductionOrders
                               join project in db.Projects on trainingOrder.ProjectId equals project.Id
                               where trainingOrder.OrderNumber == "DEV-ODC165-01" && project.InitialRequirements != null &&
                                   project.InitialRequirements.StartsWith("Development training |")
                               select project.Id).SingleOrDefaultAsync(ct);
        if (projectId == Guid.Empty) return (0, 0);

        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Projects\" WHERE \"Id\" = {projectId} FOR UPDATE", ct);
        var order = await db.ProductionOrders.SingleAsync(item =>
            item.ProjectId == projectId && item.OrderNumber == "DEV-ODC165-01", ct);
        var existing = await db.ProjectStageAssignments.AsNoTracking()
            .Where(assignment => assignment.ProjectId == projectId).ToListAsync(ct);
        var assignments = 0;
        var eligibleDefaultOwners = new Dictionary<string, Guid>();
        foreach (var (spec, userId) in accounts)
        {
            var previous = existing.Where(item => item.UserId == userId && item.Stage == spec.Stage).ToList();
            if (previous.Count == 0)
            {
                db.ProjectStageAssignments.Add(new ProjectStageAssignment(projectId, userId, spec.Stage, adminId));
                assignments++;
            }
            if (spec.DefaultOwner && (previous.Count == 0 || previous.Any(item => item.EndedAt == null)))
                eligibleDefaultOwners.Add(spec.Team, userId);
        }

        var owners = 0;
        if (order.Status is ProductionOrderStatus.Planned or ProductionOrderStatus.InProduction)
        {
            var workshops = await (from progress in db.ProductionStageProgresses
                                   join workshop in db.Workshops on progress.WorkshopId equals workshop.Id
                                   where progress.ProductionOrderId == order.Id && progress.ResponsibleUserId == null &&
                                       progress.Status != ProductionStageStatus.NotApplicable && workshop.IsActive
                                   select new { Progress = progress, workshop.Name }).ToListAsync(ct);
            foreach (var workshop in workshops)
            {
                if (!eligibleDefaultOwners.TryGetValue(workshop.Name, out var ownerId)) continue;
                db.ProductionWorkshopEvents.Add(workshop.Progress.AssignResponsibility(ownerId, adminId));
                owners++;
            }
            if (owners > 0) order.RecordWorkshopAssignment(adminId);
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return (assignments, owners);
    }

    private sealed record TestUser(string Name, string Team, string Position, ProjectStage Stage,
        string[]? Grants = null, bool Manager = false, bool DefaultOwner = false)
    {
        public string Email => $"qa.{Name.ToLowerInvariant().Replace(' ', '.')}@projectnest-dev.example";
    }
}
