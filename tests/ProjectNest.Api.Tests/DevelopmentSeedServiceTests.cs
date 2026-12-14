using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using ProjectNest.Api.Development;
using ProjectNest.Application.Identity;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Tests;

public sealed class DevelopmentSeedServiceTests
{
    [Fact]
    public async Task Seed_RequiresInteractiveAdministratorBeforeCreatingAnyRecords()
    {
        await using var provider = CreateServices();
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await db.Database.EnsureCreatedAsync();
        var seed = scope.ServiceProvider.GetRequiredService<DevelopmentSeedService>();

        var error = await Assert.ThrowsAsync<InvalidOperationException>(
            () => seed.SeedAsync("Test-only-Pass123!", CancellationToken.None));

        Assert.Contains("identity:init-admin", error.Message);
        Assert.Empty(await db.ProjectUsers.ToListAsync());
        Assert.Empty(await db.Brands.ToListAsync());
        Assert.Empty(await db.Malls.ToListAsync());
        Assert.Empty(await db.Stores.ToListAsync());
        Assert.Empty(await db.SavedContacts.ToListAsync());
    }

    [Fact]
    public async Task Seed_RejectsConflictingBrandCodeWithoutReusingExistingBrand()
    {
        await using var provider = CreateServices();
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await db.Database.EnsureCreatedAsync();
        db.JobPositions.AddRange(JobPositionCatalog.CreateEntities());
        db.SystemRoles.AddRange(SystemRoleCatalog.CreateEntities());
        await db.SaveChangesAsync();
        var identity = scope.ServiceProvider.GetRequiredService<IdentityManagementService>();
        await identity.InitializeAdministratorAsync(
            "Bootstrap Administrator",
            "bootstrap@example.test",
            "Test-only-Pass123!",
            "DESIGN_MANAGER",
            CancellationToken.None);
        db.Brands.Add(new Brand("Existing unrelated brand", "AF"));
        await db.SaveChangesAsync();

        var seed = scope.ServiceProvider.GetRequiredService<DevelopmentSeedService>();
        var error = await Assert.ThrowsAsync<InvalidOperationException>(
            () => seed.SeedAsync("Test-only-Pass123!", CancellationToken.None));

        Assert.Contains("Brand code 'AF' conflicts", error.Message);
        Assert.Equal("Existing unrelated brand", (await db.Brands.SingleAsync()).Name);
        Assert.Empty(await db.Stores.ToListAsync());
    }

    [Fact]
    public async Task Seed_AfterBootstrap_IsRepeatableWithoutChangingExistingUsers()
    {
        await using var provider = CreateServices();
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await db.Database.EnsureCreatedAsync();
        db.JobPositions.AddRange(JobPositionCatalog.CreateEntities());
        db.SystemRoles.AddRange(SystemRoleCatalog.CreateEntities());
        await db.SaveChangesAsync();
        var identity = scope.ServiceProvider.GetRequiredService<IdentityManagementService>();
        var administrator = await identity.InitializeAdministratorAsync(
            "Bootstrap Administrator",
            "bootstrap@example.test",
            "Test-only-Pass123!",
            "DESIGN_MANAGER",
            CancellationToken.None);
        var seed = scope.ServiceProvider.GetRequiredService<DevelopmentSeedService>();

        var first = await seed.SeedAsync("Test-only-Pass123!", CancellationToken.None);
        var second = await seed.SeedAsync("Different-test-pass456!", CancellationToken.None);

        Assert.Equal(5, first.BrandsAdded);
        Assert.Equal(5, first.MallsAdded);
        Assert.Equal(9, first.StoresAdded);
        Assert.Equal(10, first.ContactsAdded);
        Assert.Equal(6, first.UsersAdded);
        Assert.Equal(0, second.BrandsAdded);
        Assert.Equal(0, second.MallsAdded);
        Assert.Equal(0, second.StoresAdded);
        Assert.Equal(0, second.ContactsAdded);
        Assert.Equal(0, second.UsersAdded);
        Assert.Equal(6, second.UsersSkipped);
        var adminAfter = await identity.GetUserAsync(administrator.Id, CancellationToken.None);
        Assert.NotNull(adminAfter);
        Assert.Equal(administrator.Email, adminAfter.Email);
        var account = await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>()
            .FindByEmailAsync("avery.north@projectnest-dev.example");
        Assert.NotNull(account);
        Assert.True(await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>()
            .CheckPasswordAsync(account, "Test-only-Pass123!"));
    }

    private static ServiceProvider CreateServices()
    {
        var services = new ServiceCollection()
            .AddLogging()
            .AddDbContext<ProjectNestDbContext>(options => options
                .UseInMemoryDatabase(Guid.NewGuid().ToString())
                .ConfigureWarnings(warnings =>
                    warnings.Ignore(InMemoryEventId.TransactionIgnoredWarning)));
        services.AddIdentityCore<ApplicationUser>()
            .AddRoles<ApplicationRole>()
            .AddEntityFrameworkStores<ProjectNestDbContext>();
        services.AddScoped<IdentityManagementService>();
        services.AddScoped<IIdentityManagementService>(
            provider => provider.GetRequiredService<IdentityManagementService>());
        services.AddScoped<DevelopmentSeedService>();
        return services.BuildServiceProvider();
    }
}
