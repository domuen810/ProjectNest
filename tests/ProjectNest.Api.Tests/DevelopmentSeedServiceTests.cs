using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using ProjectNest.Api.Development;
using ProjectNest.Application.Identity;
using ProjectNest.Application.Stores;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;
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
        var existingStore = await db.Stores.FirstAsync();
        var originalCode = existingStore.StoreCode;
        existingStore.UpdateIdentityDetails("Updated shop", existingStore.StoreType!.Value);
        await db.SaveChangesAsync();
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
        Assert.Equal("Updated shop", existingStore.ShopNumber);
        Assert.Equal(originalCode, existingStore.StoreCode);
        Assert.Equal(9, await db.Stores.CountAsync());
        var adminAfter = await identity.GetUserAsync(administrator.Id, CancellationToken.None);
        Assert.NotNull(adminAfter);
        Assert.Equal(administrator.Email, adminAfter.Email);
        var account = await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>()
            .FindByEmailAsync("avery.north@projectnest-dev.example");
        Assert.NotNull(account);
        Assert.True(await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>()
            .CheckPasswordAsync(account, "Test-only-Pass123!"));
    }

    [Fact]
    public async Task Seed_RecognizesLegacyStoreCodeWithoutChangingExistingStore()
    {
        await using var provider = CreateServices();
        await using var scope = provider.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<ProjectNestDbContext>();
        await db.Database.EnsureCreatedAsync();
        db.JobPositions.AddRange(JobPositionCatalog.CreateEntities());
        db.SystemRoles.AddRange(SystemRoleCatalog.CreateEntities());
        await db.SaveChangesAsync();
        await scope.ServiceProvider.GetRequiredService<IdentityManagementService>()
            .InitializeAdministratorAsync("Bootstrap Administrator", "bootstrap@example.test",
                "Test-only-Pass123!", "DESIGN_MANAGER", CancellationToken.None);
        var brand = new Brand("Aster & Finch", "AF");
        var mall = new Mall("Harbor Point", "Lakeside", "18 Harbor Way, Lakeside, LS 1028");
        var legacy = new Store(brand.Id, mall.Id, "AF-HBR-001", "Existing shop", StoreType.PermanentCounter);
        db.AddRange(brand, mall, legacy);
        await db.SaveChangesAsync();

        var seed = scope.ServiceProvider.GetRequiredService<DevelopmentSeedService>();
        var first = await seed.SeedAsync("Test-only-Pass123!", CancellationToken.None);
        var second = await seed.SeedAsync("Test-only-Pass123!", CancellationToken.None);

        Assert.Equal(8, first.StoresAdded);
        Assert.Equal(0, second.StoresAdded);
        Assert.Equal(9, await db.Stores.CountAsync());
        Assert.Equal("AF-HBR-001", legacy.StoreCode);
        Assert.Equal("Existing shop", legacy.ShopNumber);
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
        services.AddScoped<IStoreCreationRepository, InMemoryStoreCreationRepository>();
        services.AddScoped<StoreCreationService>();
        services.AddScoped<DevelopmentSeedService>();
        return services.BuildServiceProvider();
    }

    private sealed class InMemoryStoreCreationRepository(ProjectNestDbContext db) : IStoreCreationRepository
    {
        private long sequence;
        public Task<bool> BrandExistsAsync(Guid id, CancellationToken token) =>
            db.Brands.AnyAsync(brand => brand.Id == id, token);
        public Task<bool> MallExistsAsync(Guid id, CancellationToken token) =>
            db.Malls.AnyAsync(mall => mall.Id == id, token);
        public Task<long> GetNextStoreCodeNumberAsync(CancellationToken token) =>
            Task.FromResult(++sequence);
        public Task<bool> StoreCodeExistsAsync(string code, CancellationToken token) =>
            db.Stores.AnyAsync(store => store.StoreCode == code, token);
        public void Add(Store store) => db.Stores.Add(store);
        public Task SaveChangesAsync(CancellationToken token) => db.SaveChangesAsync(token);
    }
}
