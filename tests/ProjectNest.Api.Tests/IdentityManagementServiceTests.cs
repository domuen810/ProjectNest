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

    private static async Task SeedIdentityCatalogsAsync(ProjectNestDbContext dbContext)
    {
        dbContext.JobPositions.AddRange(JobPositionCatalog.CreateEntities());
        dbContext.SystemRoles.AddRange(SystemRoleCatalog.CreateEntities());
        await dbContext.SaveChangesAsync();
    }
}
