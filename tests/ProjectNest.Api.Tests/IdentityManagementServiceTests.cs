using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using ProjectNest.Application.Identity;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Tests;

public sealed class IdentityManagementServiceTests
{
    [Fact]
    public async Task InitializeAdministrator_CreatesLinkedAccountAndRejectsRepeatInitialization()
    {
        var services = new ServiceCollection()
            .AddLogging()
            .AddDbContext<ProjectNestDbContext>(options => options
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .ConfigureWarnings(warnings =>
                    warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)))
            .AddIdentityCore<ApplicationUser>()
            .AddRoles<ApplicationRole>()
            .AddEntityFrameworkStores<ProjectNestDbContext>()
            .Services
            .BuildServiceProvider();
        await using var serviceProvider = services;
        await using var scope = serviceProvider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);

        var managementService = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());

        var administrator = await managementService.InitializeAdministratorAsync(
            "MVP Administrator",
            "admin@example.test",
            "Test-only-Pass123!",
            "DESIGN_MANAGER",
            CancellationToken.None);

        var domainUser = await dbContext.ProjectUsers
            .Include(user => user.SystemRoles)
            .SingleAsync();
        var identityUser = await dbContext.Users.SingleAsync();

        Assert.Equal(domainUser.Id, administrator.Id);
        Assert.Equal(domainUser.Id, identityUser.Id);
        Assert.Equal("DESIGN_MANAGER", administrator.JobPositionCode);
        Assert.Equal(["ADMIN"], administrator.SystemRoleCodes);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageUsers, administrator.Permissions);
        Assert.Equal(
            JobPositionCatalog.All.Single(position => position.Code == "DESIGN_MANAGER").Id,
            domainUser.JobPositionId);
        Assert.Equal(["ADMIN"], domainUser.SystemRoles.Select(role => role.Code));

        await Assert.ThrowsAsync<IdentityConflictException>(() =>
            managementService.InitializeAdministratorAsync(
                "Another Administrator",
                "second-admin@example.test",
                "Test-only-Pass123!",
                "DESIGNER",
                CancellationToken.None));

        Assert.Equal(1, await dbContext.ProjectUsers.CountAsync());
        Assert.Equal(1, await dbContext.Users.CountAsync());
    }

    [Fact]
    public async Task CreateUser_RejectsRoleCodesOutsideTheFixedCatalogWithoutCreatingRecords()
    {
        var services = new ServiceCollection()
            .AddLogging()
            .AddDbContext<ProjectNestDbContext>(options => options
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .ConfigureWarnings(warnings =>
                    warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)))
            .AddIdentityCore<ApplicationUser>()
            .AddRoles<ApplicationRole>()
            .AddEntityFrameworkStores<ProjectNestDbContext>()
            .Services
            .BuildServiceProvider();
        await using var serviceProvider = services;
        await using var scope = serviceProvider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);

        var managementService = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());

        var exception = await Assert.ThrowsAsync<IdentityValidationException>(() =>
            managementService.CreateUserAsync(
                new CreateIdentityUserCommand(
                    "Unassigned User",
                    "unassigned@example.test",
                    "Test-only-Pass123!",
                    "DESIGNER",
                    ["CUSTOM_ROLE"]),
                CancellationToken.None));

        Assert.Contains("systemRoleCodes", exception.Errors.Keys);
        Assert.Empty(await dbContext.ProjectUsers.ToListAsync());
        Assert.Empty(await dbContext.Users.ToListAsync());
    }

    [Fact]
    public async Task UpdateUser_SynchronizesProfilePositionActiveStateAndRoleAssignments()
    {
        var services = new ServiceCollection()
            .AddLogging()
            .AddDbContext<ProjectNestDbContext>(options => options
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .ConfigureWarnings(warnings =>
                    warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)))
            .AddIdentityCore<ApplicationUser>()
            .AddRoles<ApplicationRole>()
            .AddEntityFrameworkStores<ProjectNestDbContext>()
            .Services
            .BuildServiceProvider();
        await using var serviceProvider = services;
        await using var scope = serviceProvider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);

        var managementService = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());
        var createdUser = await managementService.CreateUserAsync(
            new CreateIdentityUserCommand(
                "Design Staff",
                "designer@example.test",
                "Test-only-Pass123!",
                "DESIGNER",
                ["STAFF"]),
            CancellationToken.None);

        var updatedUser = await managementService.UpdateUserAsync(
            createdUser.Id,
            new UpdateIdentityUserCommand(
                "Workshop Manager",
                "workshop@example.test",
                "ENGINEER_MANAGER",
                false,
                ["MANAGER"]),
            CancellationToken.None);

        Assert.NotNull(updatedUser);
        Assert.Equal("Workshop Manager", updatedUser.Name);
        Assert.Equal("workshop@example.test", updatedUser.Email);
        Assert.Equal("ENGINEER_MANAGER", updatedUser.JobPositionCode);
        Assert.False(updatedUser.IsActive);
        Assert.Equal(["MANAGER"], updatedUser.SystemRoleCodes);
        Assert.Contains(SystemRoleCatalog.Permissions.ManageProjects, updatedUser.Permissions);
        Assert.DoesNotContain(SystemRoleCatalog.Permissions.ManageUsers, updatedUser.Permissions);

        var domainUser = await dbContext.ProjectUsers
            .Include(user => user.SystemRoles)
            .SingleAsync();
        var identityUser = await dbContext.Users.SingleAsync();
        Assert.Equal("Workshop Manager", domainUser.Name);
        Assert.Equal("workshop@example.test", domainUser.Email);
        Assert.False(domainUser.IsActive);
        Assert.Equal(["MANAGER"], domainUser.SystemRoles.Select(role => role.Code));
        Assert.Equal("workshop@example.test", identityUser.Email);
        Assert.Equal("workshop@example.test", identityUser.UserName);
    }

    [Fact]
    public async Task ManageAccess_StoresRolesIndependentlyFromMilestonePermissions()
    {
        await using var provider = CreateIdentityServices();
        await using var scope = provider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);
        var service = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());
        var user = await service.CreateUserAsync(
            new CreateIdentityUserCommand(
                "Permission User",
                "permission@example.test",
                "Test-only-Pass123!",
                "QC_INSPECTOR",
                ["STAFF"]),
            CancellationToken.None);

        var updated = await service.UpdateUserAccessAsync(
            user.Id,
            new UpdateIdentityUserAccessCommand(
                ["MANAGER"],
                ["design.approval", "production.quality.final.inspect"]),
            CancellationToken.None);

        Assert.NotNull(updated);
        Assert.Equal(["MANAGER"], updated.SystemRoleCodes);
        Assert.Equal(
            ["design.approval", "production.quality.final.inspect"],
            updated.MilestonePermissionCodes);
        Assert.Equal("QC_INSPECTOR", updated.JobPositionCode);
    }

    [Fact]
    public async Task ManageAccess_RejectsUnknownMilestonePermissionWithoutChangingAccess()
    {
        await using var provider = CreateIdentityServices();
        await using var scope = provider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);
        var service = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());
        var user = await service.CreateUserAsync(
            new CreateIdentityUserCommand(
                "Permission User",
                "permission@example.test",
                "Test-only-Pass123!",
                "DESIGNER",
                ["STAFF"]),
            CancellationToken.None);

        await Assert.ThrowsAsync<IdentityValidationException>(() =>
            service.UpdateUserAccessAsync(
                user.Id,
                new UpdateIdentityUserAccessCommand(
                    ["MANAGER"],
                    ["unapproved.permission"]),
                CancellationToken.None));

        var persisted = await service.GetUserAsync(user.Id, CancellationToken.None);
        Assert.NotNull(persisted);
        Assert.Equal(["STAFF"], persisted.SystemRoleCodes);
        Assert.Empty(persisted.MilestonePermissionCodes);
    }

    [Fact]
    public async Task ManageAccess_RetainsExistingGrantWhenChangingOtherGrants()
    {
        await using var provider = CreateIdentityServices();
        await using var scope = provider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);
        var service = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());
        var user = await service.CreateUserAsync(
            new CreateIdentityUserCommand(
                "Permission User", "permission@example.test", "Test-only-Pass123!",
                "DESIGNER", ["STAFF"]),
            CancellationToken.None);

        await service.UpdateUserAccessAsync(user.Id,
            new UpdateIdentityUserAccessCommand(
                ["STAFF"], ["design.approval", "production.order.create"]),
            CancellationToken.None);
        await service.UpdateUserAccessAsync(user.Id,
            new UpdateIdentityUserAccessCommand(
                ["STAFF"], ["design.approval", "production.quality.final.inspect"]),
            CancellationToken.None);
        dbContext.ChangeTracker.Clear();

        var updated = await service.GetUserAsync(user.Id, CancellationToken.None);
        Assert.NotNull(updated);
        Assert.Equal(
            ["design.approval", "production.quality.final.inspect"],
            updated.MilestonePermissionCodes);
    }

    [Fact]
    public async Task DeactivateAndReactivate_PreserveAccountAndInitialGrants()
    {
        await using var provider = CreateIdentityServices();
        await using var scope = provider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);
        var service = new IdentityManagementService(
            dbContext,
            scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>());
        var user = await service.CreateUserAsync(
            new CreateIdentityUserCommand(
                "Retained User",
                "retained@example.test",
                "Test-only-Pass123!",
                "ENGINEER",
                ["STAFF"], ["production.workshop.progress"]),
            CancellationToken.None);

        var deactivated = await service.DeactivateUserAsync(user.Id, CancellationToken.None);

        Assert.NotNull(deactivated);
        Assert.False(deactivated.IsActive);
        dbContext.ChangeTracker.Clear();
        var restored = await service.ReactivateUserAsync(user.Id, CancellationToken.None);
        Assert.NotNull(restored);
        Assert.True(restored.IsActive);
        Assert.Equal(["STAFF"], restored.SystemRoleCodes);
        Assert.Equal(["production.workshop.progress"], restored.MilestonePermissionCodes);
        Assert.Equal(1, await dbContext.ProjectUsers.CountAsync());
        Assert.Equal(1, await dbContext.Users.CountAsync());
    }

    [Fact]
    public async Task GetAuthenticatedUser_RecordsActivityOnlyForActiveUsers()
    {
        await using var provider = CreateIdentityServices();
        await using var scope = provider.CreateAsyncScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await dbContext.Database.EnsureCreatedAsync();
        await SeedIdentityCatalogsAsync(dbContext);
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var management = new IdentityManagementService(dbContext, userManager);
        var authentication = new IdentityAuthenticationService(
            dbContext,
            userManager,
            scope.ServiceProvider.GetRequiredService<SignInManager<ApplicationUser>>());
        var user = await management.CreateUserAsync(
            new CreateIdentityUserCommand(
                "Activity User", "activity@example.test", "Test-only-Pass123!",
                "DESIGNER", ["STAFF"]),
            CancellationToken.None);

        var activeUser = await authentication.GetUserAsync(user.Id, CancellationToken.None);
        Assert.NotNull(activeUser?.LastActiveAt);
        dbContext.ChangeTracker.Clear();
        Assert.Equal(activeUser.LastActiveAt, (await dbContext.Users.SingleAsync()).LastActiveAt);

        await management.DeactivateUserAsync(user.Id, CancellationToken.None);
        Assert.Null(await authentication.GetUserAsync(user.Id, CancellationToken.None));
        Assert.Equal(activeUser.LastActiveAt, (await dbContext.Users.SingleAsync()).LastActiveAt);
    }

    private static ServiceProvider CreateIdentityServices() =>
        new ServiceCollection()
            .AddLogging()
            .AddHttpContextAccessor()
            .AddAuthentication()
            .Services
            .AddDbContext<ProjectNestDbContext>(options => options
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .ConfigureWarnings(warnings =>
                    warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)))
            .AddIdentityCore<ApplicationUser>()
            .AddRoles<ApplicationRole>()
            .AddSignInManager()
            .AddEntityFrameworkStores<ProjectNestDbContext>()
            .Services
            .BuildServiceProvider();

    private static async Task SeedIdentityCatalogsAsync(ProjectNestDbContext dbContext)
    {
        dbContext.JobPositions.AddRange(JobPositionCatalog.CreateEntities());
        dbContext.SystemRoles.AddRange(SystemRoleCatalog.CreateEntities());
        await dbContext.SaveChangesAsync();
    }
}
