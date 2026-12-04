using ProjectNest.Domain.Identity;

namespace ProjectNest.Domain.Tests;

public sealed class IdentityCatalogTests
{
    [Fact]
    public void SystemRoleCatalog_ContainsOnlyConfirmedRoles()
    {
        var roleCodes = SystemRoleCatalog.All.Select(role => role.Code);

        Assert.Equal(["ADMIN", "MANAGER", "STAFF"], roleCodes);
        Assert.Equal(3, SystemRoleCatalog.All.Select(role => role.Id).Distinct().Count());
    }

    [Fact]
    public void Manager_CanManageBusinessButNotIdentityRolesOrUsers()
    {
        var manager = SystemRoleCatalog.FindByCode(SystemRoleCatalog.ManagerCode);

        Assert.NotNull(manager);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageProjects, manager.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageSurveys, manager.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageDrawings, manager.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageProduction, manager.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageDirectory, manager.Permissions);
        Assert.DoesNotContain(SystemRoleCatalog.Permissions.ManageUsers, manager.Permissions);
        Assert.DoesNotContain(SystemRoleCatalog.Permissions.ManageRoles, manager.Permissions);
    }

    [Fact]
    public void Staff_CanViewProjectsAndDirectoryButOnlyManageAssignedWorkflows()
    {
        var staff = SystemRoleCatalog.FindByCode(SystemRoleCatalog.StaffCode);

        Assert.NotNull(staff);
        Assert.Contains(SystemRoleCatalog.Permissions.ViewProjects, staff.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ViewDirectory, staff.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageAssignedSurveys, staff.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageAssignedDrawings, staff.Permissions);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageAssignedProduction, staff.Permissions);
        Assert.DoesNotContain(SystemRoleCatalog.Permissions.ManageProjects, staff.Permissions);
        Assert.DoesNotContain(SystemRoleCatalog.Permissions.ManageDirectory, staff.Permissions);
    }

    [Fact]
    public void JobPositionCatalog_ContainsOnlyConfirmedPositions()
    {
        var positionCodes = JobPositionCatalog.All.Select(position => position.Code);

        Assert.Equal(
            ["DESIGN_MANAGER", "DESIGNER", "ENGINEER_MANAGER", "ENGINEER", "QC_INSPECTOR"],
            positionCodes);
        Assert.Equal(5, JobPositionCatalog.All.Select(position => position.Id).Distinct().Count());
    }
}
