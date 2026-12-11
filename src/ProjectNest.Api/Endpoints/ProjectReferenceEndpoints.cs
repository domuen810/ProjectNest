using Microsoft.EntityFrameworkCore;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class ProjectReferenceEndpoints
{
    public static void MapProjectReferenceEndpoints(this WebApplication app)
    {
        app.MapGet("/api/project-reference/brands", async (ProjectNestDbContext db, CancellationToken ct) =>
            await db.Brands.AsNoTracking()
                .Where(brand => brand.IsActive)
                .OrderBy(brand => brand.Name)
                .Select(brand => new ProjectBrandOption(brand.Id, brand.Name, brand.Code))
                .ToListAsync(ct))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjectBrandOptions");

        app.MapGet("/api/project-reference/malls", async (ProjectNestDbContext db, CancellationToken ct) =>
            await db.Malls.AsNoTracking()
                .Where(mall => mall.IsActive)
                .OrderBy(mall => mall.Name)
                .Select(mall => new ProjectMallOption(mall.Id, mall.Name, mall.City))
                .ToListAsync(ct))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjectMallOptions");
    }
}

public sealed record ProjectBrandOption(Guid Id, string Name, string Code);
public sealed record ProjectMallOption(Guid Id, string Name, string City);
