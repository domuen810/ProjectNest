using Microsoft.AspNetCore.Identity;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Identity;
using ProjectNest.Application.Stores;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Contacts;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Malls;
using ProjectNest.Domain.Stores;
using ProjectNest.Infrastructure.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Development;

public sealed class DevelopmentSeedService(
    ProjectNestDbContext dbContext,
    IIdentityManagementService identityManagementService,
    StoreCreationService storeCreation,
    RoleManager<ApplicationRole> roleManager)
{
    public async Task<DevelopmentSeedResult> SeedAsync(
        string testUserPassword,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(testUserPassword))
        {
            throw new InvalidOperationException(
                "DevelopmentSeed:TestUserPassword must be configured before seeding development users.");
        }

        var administratorExists = await dbContext.ProjectUsers
            .AnyAsync(
                user => user.SystemRoles.Any(role => role.Code == SystemRoleCatalog.AdminCode),
                cancellationToken);
        if (!administratorExists)
        {
            throw new InvalidOperationException(
                "Initialize the first administrator using the interactive identity:init-admin command before running development seed data.");
        }

        var result = new DevelopmentSeedCounts();
        await SeedIdentityCatalogsAsync(result, cancellationToken);
        await using (var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            await SeedReferenceDataAsync(result, cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        await SeedUsersAsync(testUserPassword, result, cancellationToken);

        return new DevelopmentSeedResult(
            result.BrandsAdded,
            result.MallsAdded,
            result.StoresAdded,
            result.ContactsAdded,
            result.SystemRolesAdded,
            result.JobPositionsAdded,
            result.UsersAdded,
            result.UsersSkipped);
    }

    private async Task SeedIdentityCatalogsAsync(
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        foreach (var definition in SystemRoleCatalog.All)
        {
            if (!await dbContext.SystemRoles.AnyAsync(
                    role => role.Code == definition.Code,
                    cancellationToken))
            {
                dbContext.SystemRoles.Add(SystemRoleCatalog.CreateEntities()
                    .Single(role => role.Code == definition.Code));
                result.SystemRolesAdded++;
            }

            if (!await roleManager.RoleExistsAsync(definition.Code))
            {
                var roleResult = await roleManager.CreateAsync(new ApplicationRole
                {
                    Id = definition.Id,
                    Name = definition.Code
                });
                if (!roleResult.Succeeded)
                {
                    throw new InvalidOperationException(
                        $"Could not create ASP.NET Identity role '{definition.Code}': " +
                        string.Join("; ", roleResult.Errors.Select(error => error.Description)));
                }
            }
        }

        foreach (var definition in JobPositionCatalog.All)
        {
            if (!await dbContext.JobPositions.AnyAsync(
                    position => position.Code == definition.Code,
                    cancellationToken))
            {
                dbContext.JobPositions.Add(JobPositionCatalog.CreateEntities()
                    .Single(position => position.Code == definition.Code));
                result.JobPositionsAdded++;
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task SeedReferenceDataAsync(
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        var brands = new BrandSeed[]
        {
            new("Aster & Finch", "AF"),
            new("Morrow Lane", "ML"),
            new("Northlight Atelier", "NLA"),
            new("Juniper House Home and Lifestyle Collection", "JHLC"),
            new("Verde Form", "VF"),
            new("L'Oréal Paris", "LOREAL"),
            new("Lancôme", "LANCOME"),
            new("Kiehl's", "KIEHLS"),
            new("YSL Beauty", "YSL"),
            new("Guerlain", "GUERLAIN")
        };
        var brandByCode = await AddBrandsAsync(brands, result, cancellationToken);

        var malls = new MallSeed[]
        {
            new("Harbor Point", "HBR", "Lakeside", "18 Harbor Way, Lakeside, LS 1028"),
            new("Cedar Square", "CED", "Northbridge", "240 Cedar Avenue, Northbridge, NB 2046"),
            new("The Meridian Galleries and Riverside Promenade", "MER", "Riverside",
                "1 Meridian Promenade, Riverside, RV 3100"),
            new("Maple Court", "MAP", "Westhaven", "77 Maple Street, Westhaven, WH 4082"),
            new("Orchid District Central", "ODC", "Eastford", "905 Orchid Boulevard, Eastford, EF 5104"),
            new("Plaza 66", "P66", "Shanghai", "1266 West Nanjing Rd, Jing'an"),
            new("SKP Beijing", "SKP", "Beijing", "11 Jianguomen Outer St, Chaoyang"),
            new("Taikoo Li Chengdu", "TLC", "Chengdu", "8 Middle Shamao St, Jinjiang"),
            new("TaiKoo Hui", "TKH", "Guangzhou", "383 Tianhe Rd, Tianhe"),
            new("Harbour City", "HC", "Hong Kong", "Address pending"),
            new("IFS Chengdu", "IFS", "Chengdu", "Address pending"),
            new("MixC Shenzhen", "MIXC", "Shenzhen", "Address pending")
        };
        var mallByName = await AddMallsAsync(malls, result, cancellationToken);

        StoreSeed[] stores =
        [
            new("AF-HBR-001", brandByCode["AF"], mallByName[("Harbor Point", "Lakeside")],
                "G-12", StoreType.PermanentCounter, StoreStatus.Open),
            new("AF-CED-002", brandByCode["AF"], mallByName[("Cedar Square", "Northbridge")],
                "L1-108", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("ML-MER-001", brandByCode["ML"], mallByName[
                ("The Meridian Galleries and Riverside Promenade", "Riverside")],
                "B2-21", StoreType.IndependentBeautyRoom, StoreStatus.Open),
            new("ML-MAP-002", brandByCode["ML"], mallByName[("Maple Court", "Westhaven")],
                "Level 2, Unit 214", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("NLA-ORC-001", brandByCode["NLA"], mallByName[
                ("Orchid District Central", "Eastford")],
                "F1-075", StoreType.IndependentBeautyRoom, StoreStatus.PreOpening),
            new("JHLC-HBR-001", brandByCode["JHLC"], mallByName[("Harbor Point", "Lakeside")],
                "G-34A", StoreType.PermanentCounter, StoreStatus.Open),
            new("JHLC-MER-002", brandByCode["JHLC"], mallByName[
                ("The Meridian Galleries and Riverside Promenade", "Riverside")],
                "Promenade 16", StoreType.IndependentBeautyRoom, StoreStatus.Open),
            new("VF-CED-001", brandByCode["VF"], mallByName[("Cedar Square", "Northbridge")],
                "G-07", StoreType.PermanentCounter, StoreStatus.Open),
            new("VF-ORC-002", brandByCode["VF"], mallByName[
                ("Orchid District Central", "Eastford")],
                "F2-121", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("LOREAL-P66-L1-101", brandByCode["LOREAL"], mallByName[("Plaza 66", "Shanghai")],
                "L1-101", StoreType.PermanentCounter, StoreStatus.Open),
            new("LANCOME-SKP-L1-102", brandByCode["LANCOME"], mallByName[("SKP Beijing", "Beijing")],
                "L1-102", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("KIEHLS-HC-L1-103", brandByCode["KIEHLS"], mallByName[("Harbour City", "Hong Kong")],
                "L1-103", StoreType.PermanentCounter, StoreStatus.Open),
            new("YSL-IFS-L1-104", brandByCode["YSL"], mallByName[("IFS Chengdu", "Chengdu")],
                "L1-104", StoreType.PermanentCounter, StoreStatus.Closed),
            new("GUERLAIN-MIXC-L1-105", brandByCode["GUERLAIN"], mallByName[("MixC Shenzhen", "Shenzhen")],
                "L1-105", StoreType.PermanentCounter, StoreStatus.Closed),
            new("AF-ODC-ODC165", brandByCode["AF"], mallByName[("Orchid District Central", "Eastford")],
                "ODC165", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("AF-MAP-MC011", brandByCode["AF"], mallByName[("Maple Court", "Westhaven")],
                "MC011", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("KIEHLS-P66-PL205", brandByCode["KIEHLS"], mallByName[("Plaza 66", "Shanghai")],
                "PL205", StoreType.PermanentCounter, StoreStatus.PreOpening),
            new("KIEHLS-P66-PL211", brandByCode["KIEHLS"], mallByName[("Plaza 66", "Shanghai")],
                "PL211", StoreType.PermanentCounter, StoreStatus.PreOpening)
        ];
        await AddStoresAsync(stores, result, cancellationToken);

        ContactSeed[] contacts =
        [
            new(brandByCode["AF"], null, "Elena Marsh",
                "Retail Operations Director", "+1-202-555-0147", "elena.marsh@aster-finch.example"),
            new(brandByCode["ML"], null, "Theo Park",
                "Visual Merchandising Lead", "+1-202-555-0182", "theo.park@morrow-lane.example"),
            new(brandByCode["NLA"], null, "Mina Vale",
                "Design Partnerships Manager", "+1-202-555-0169",
                "mina.vale@northlight-atelier.example"),
            new(brandByCode["JHLC"], null, "Adrian Cole",
                "National Store Development Manager", "+1-202-555-0124",
                "adrian.cole@juniper-house.example"),
            new(brandByCode["VF"], null, "Sofia Reed",
                "Retail Delivery Coordinator", "+1-202-555-0195", "sofia.reed@verde-form.example"),
            new(null, mallByName[("Harbor Point", "Lakeside")], "Owen Bell",
                "Tenancy Delivery Manager", "+1-202-555-0118", "owen.bell@harbor-point.example"),
            new(null, mallByName[("Cedar Square", "Northbridge")], "Leah Stone",
                "Retail Design Coordinator", "+1-202-555-0176", "leah.stone@cedar-square.example"),
            new(null, mallByName[("The Meridian Galleries and Riverside Promenade", "Riverside")],
                "Calvin Brooks", "Senior Projects and Fit-out Manager",
                "+1-202-555-0131", "calvin.brooks@meridian-galleries.example"),
            new(null, mallByName[("Maple Court", "Westhaven")], "Nora Ellis",
                "Mall Operations Executive", "+1-202-555-0155",
                "nora.ellis@maple-court.example"),
            new(null, mallByName[("Orchid District Central", "Eastford")], "Jules Hart",
                "Leasing and Projects Manager", "+1-202-555-0109",
                "jules.hart@orchid-district.example")
        ];
        await AddContactsAsync(contacts, result, cancellationToken);
        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private async Task<Dictionary<string, Guid>> AddBrandsAsync(
        IReadOnlyList<BrandSeed> seeds,
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        var added = new Dictionary<string, Brand>(StringComparer.OrdinalIgnoreCase);
        foreach (var seed in seeds)
        {
            var matches = await dbContext.Brands
                .Where(brand => brand.Code == seed.Code)
                .ToListAsync(cancellationToken);
            if (matches.Count > 1 ||
                (matches.Count == 1 && !string.Equals(
                    matches[0].Name,
                    seed.Name,
                    StringComparison.OrdinalIgnoreCase)))
            {
                throw new InvalidOperationException(
                    $"Brand code '{seed.Code}' conflicts with an existing Brand. No existing Brand will be changed.");
            }

            var existing = matches.SingleOrDefault();
            if (existing is null)
            {
                existing = new Brand(seed.Name, seed.Code);
                dbContext.Brands.Add(existing);
                result.BrandsAdded++;
                added[seed.Code] = existing;
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return seeds.ToDictionary(
            seed => seed.Code,
            seed => added.TryGetValue(seed.Code, out var brand)
                ? brand.Id
                : dbContext.Brands.Single(existing => existing.Code == seed.Code).Id,
            StringComparer.OrdinalIgnoreCase);
    }

    private async Task<Dictionary<(string Name, string City), Guid>> AddMallsAsync(
        IReadOnlyList<MallSeed> seeds,
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        var added = new Dictionary<(string, string), Mall>();
        foreach (var seed in seeds)
        {
            var existing = await dbContext.Malls.SingleOrDefaultAsync(
                mall => mall.Code == seed.Code || (mall.Name == seed.Name && mall.City == seed.City),
                cancellationToken);
            if (existing != null && (existing.Name != seed.Name || existing.City != seed.City))
                throw new InvalidOperationException($"Mall code '{seed.Code}' conflicts with an existing Mall.");
            if (existing is null)
            {
                existing = new Mall(seed.Name, seed.Code, seed.City, seed.Address);
                dbContext.Malls.Add(existing);
                result.MallsAdded++;
                added[(seed.Name, seed.City)] = existing;
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return seeds.ToDictionary(
            seed => (seed.Name, seed.City),
            seed => added.TryGetValue((seed.Name, seed.City), out var mall)
                ? mall.Id
                : dbContext.Malls.Single(existing =>
                    existing.Name == seed.Name && existing.City == seed.City).Id);
    }

    private async Task AddStoresAsync(
        IReadOnlyList<StoreSeed> seeds,
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        foreach (var seed in seeds)
        {
            // Stable IDs identify newly seeded Stores independently of editable details and generated codes.
            var seedId = new Guid(SHA256.HashData(
                Encoding.UTF8.GetBytes($"ProjectNest.Development.Store:{seed.Code}"))[..16]);
            if (await dbContext.Stores.AnyAsync(
                    store => store.Id == seedId ||
                        (store.BrandId == seed.BrandId && store.MallId == seed.MallId &&
                         store.ShopNumber != null && store.ShopNumber.ToUpper() == seed.ShopNumber.ToUpper()),
                    cancellationToken))
            {
                continue;
            }

            var store = await storeCreation.CreateAsync(
                seed.BrandId, seed.MallId, seed.ShopNumber, seed.StoreType,
                seed.Status == StoreStatus.Closed ? StoreStatus.Open : seed.Status, cancellationToken, seedId);
            if (seed.Status == StoreStatus.Closed) store.MarkAsClosed();
            result.StoresAdded++;
        }
    }

    private async Task AddContactsAsync(
        IReadOnlyList<ContactSeed> seeds,
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        foreach (var seed in seeds)
        {
            var exists = await dbContext.SavedContacts.AnyAsync(
                contact =>
                    contact.BrandId == seed.BrandId &&
                    contact.MallId == seed.MallId &&
                    contact.Email == seed.Email,
                cancellationToken);
            if (exists)
            {
                continue;
            }

            dbContext.SavedContacts.Add(new SavedContact(
                seed.BrandId,
                seed.MallId,
                seed.Name,
                seed.Position,
                seed.Phone,
                seed.Email));
            result.ContactsAdded++;
        }
    }

    private async Task SeedUsersAsync(
        string password,
        DevelopmentSeedCounts result,
        CancellationToken cancellationToken)
    {
        UserSeed[] users =
        [
            new("Avery North", "avery.north@projectnest-dev.example", "DESIGN_MANAGER", "ADMIN"),
            new("Maya Chen", "maya.chen@projectnest-dev.example", "DESIGNER", "MANAGER"),
            new("Rowan Blake", "rowan.blake@projectnest-dev.example", "DESIGNER", "STAFF"),
            new("Elliot Shaw", "elliot.shaw@projectnest-dev.example", "ENGINEER_MANAGER", "MANAGER"),
            new("Iris Bennett", "iris.bennett@projectnest-dev.example", "ENGINEER", "STAFF"),
            new("Noah Sterling", "noah.sterling@projectnest-dev.example", "QC_INSPECTOR", "STAFF")
        ];

        foreach (var seed in users)
        {
            if (await dbContext.ProjectUsers.AnyAsync(
                    user => user.Email.ToLower() == seed.Email,
                    cancellationToken))
            {
                result.UsersSkipped++;
                continue;
            }

            await identityManagementService.CreateUserAsync(
                new CreateIdentityUserCommand(
                    seed.Name,
                    seed.Email,
                    password,
                    seed.JobPosition,
                    [seed.SystemRole]),
                cancellationToken);
            result.UsersAdded++;
        }
    }

    private sealed class DevelopmentSeedCounts
    {
        public int BrandsAdded { get; set; }
        public int MallsAdded { get; set; }
        public int StoresAdded { get; set; }
        public int ContactsAdded { get; set; }
        public int SystemRolesAdded { get; set; }
        public int JobPositionsAdded { get; set; }
        public int UsersAdded { get; set; }
        public int UsersSkipped { get; set; }
    }

    private sealed record BrandSeed(string Name, string Code);
    private sealed record MallSeed(string Name, string Code, string City, string Address);
    private sealed record StoreSeed(
        string Code,
        Guid BrandId,
        Guid MallId,
        string ShopNumber,
        StoreType StoreType,
        StoreStatus Status);
    private sealed record ContactSeed(
        Guid? BrandId,
        Guid? MallId,
        string Name,
        string Position,
        string Phone,
        string Email);
    private sealed record UserSeed(
        string Name,
        string Email,
        string JobPosition,
        string SystemRole);
}

public sealed record DevelopmentSeedResult(
    int BrandsAdded,
    int MallsAdded,
    int StoresAdded,
    int ContactsAdded,
    int SystemRolesAdded,
    int JobPositionsAdded,
    int UsersAdded,
    int UsersSkipped);
