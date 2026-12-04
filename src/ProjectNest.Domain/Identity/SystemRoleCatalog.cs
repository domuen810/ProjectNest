namespace ProjectNest.Domain.Identity;

public static class SystemRoleCatalog
{
    public const string AdminCode = "ADMIN";
    public const string ManagerCode = "MANAGER";
    public const string StaffCode = "STAFF";

    public static class Permissions
    {
        public const string ViewProjects = "projects.view";
        public const string ManageProjects = "projects.manage";
        public const string ManageSurveys = "surveys.manage";
        public const string ManageAssignedSurveys = "surveys.manage-assigned";
        public const string ManageDrawings = "drawings.manage";
        public const string ManageAssignedDrawings = "drawings.manage-assigned";
        public const string ManageProduction = "production.manage";
        public const string ManageAssignedProduction = "production.manage-assigned";
        public const string ViewDirectory = "directory.view";
        public const string ManageDirectory = "directory.manage";
        public const string ManageUsers = "identity.users.manage";
        public const string ManageRoles = "identity.roles.manage";
    }

    public static IReadOnlyList<SystemRoleDefinition> All { get; } =
        Array.AsReadOnly<SystemRoleDefinition>(
    [
        new(
            Guid.Parse("a1000000-0000-4000-8000-000000000001"),
            AdminCode,
            "Administrator",
            Array.AsReadOnly<string>(
            [
                Permissions.ViewProjects,
                Permissions.ManageProjects,
                Permissions.ManageSurveys,
                Permissions.ManageAssignedSurveys,
                Permissions.ManageDrawings,
                Permissions.ManageAssignedDrawings,
                Permissions.ManageProduction,
                Permissions.ManageAssignedProduction,
                Permissions.ViewDirectory,
                Permissions.ManageDirectory,
                Permissions.ManageUsers,
                Permissions.ManageRoles
            ])),
        new(
            Guid.Parse("a1000000-0000-4000-8000-000000000002"),
            ManagerCode,
            "Manager",
            Array.AsReadOnly<string>(
            [
                Permissions.ViewProjects,
                Permissions.ManageProjects,
                Permissions.ManageSurveys,
                Permissions.ManageDrawings,
                Permissions.ManageProduction,
                Permissions.ViewDirectory,
                Permissions.ManageDirectory
            ])),
        new(
            Guid.Parse("a1000000-0000-4000-8000-000000000003"),
            StaffCode,
            "Staff",
            Array.AsReadOnly<string>(
            [
                Permissions.ViewProjects,
                Permissions.ManageAssignedSurveys,
                Permissions.ManageAssignedDrawings,
                Permissions.ManageAssignedProduction,
                Permissions.ViewDirectory
            ]))
    ]);

    public static SystemRoleDefinition? FindByCode(string code) =>
        All.SingleOrDefault(role => string.Equals(role.Code, code, StringComparison.Ordinal));

    public static IReadOnlyList<SystemRole> CreateEntities() =>
        All.Select(role => new SystemRole(role.Id, role.Code, role.Name)).ToArray();
}

public sealed record SystemRoleDefinition(
    Guid Id,
    string Code,
    string Name,
    IReadOnlyList<string> Permissions);
