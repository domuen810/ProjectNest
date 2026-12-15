using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class ProjectReferenceEndpoints
{
    public static void MapProjectReferenceEndpoints(this WebApplication app)
    {
        app.MapGet("/api/contacts", async (ProjectNestDbContext db, CancellationToken ct) =>
            await (
                from contact in db.SavedContacts.AsNoTracking()
                join brand in db.Brands on contact.BrandId equals brand.Id into brands
                from brand in brands.DefaultIfEmpty()
                join mall in db.Malls on contact.MallId equals mall.Id into malls
                from mall in malls.DefaultIfEmpty()
                orderby contact.Name, contact.Id
                select new
                {
                    contact.Id, contact.Name, contact.Position, contact.Phone, contact.Email, contact.IsActive,
                    Association = contact.BrandId.HasValue ? brand!.Name : mall!.Name
                }).ToListAsync(ct))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewDirectory)
            .WithName("GetSavedContacts");

        app.MapGet("/api/project-reference/designers", async (
            IProjectCreationReferenceService references, CancellationToken cancellationToken) =>
                await references.GetDesignersAsync(cancellationToken))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects)
            .WithName("GetProjectDesignerOptions")
            .WithSummary("List active users eligible for responsible Designer assignment")
            .Produces<IReadOnlyList<ProjectDesignerOption>>(StatusCodes.Status200OK);

        app.MapGet("/api/project-reference/contacts", async (
            Guid? brandId, Guid? mallId, IProjectCreationReferenceService references,
            CancellationToken cancellationToken) =>
        {
            if (brandId.HasValue == mallId.HasValue || brandId == Guid.Empty || mallId == Guid.Empty)
            {
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["owner"] = ["Select exactly one Brand or Mall."]
                });
            }

            return Results.Ok(await references.GetContactsAsync(brandId, mallId, cancellationToken));
        })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects)
            .WithName("GetProjectContactOptions")
            .WithSummary("List active Saved Contacts for one Brand or Mall")
            .Produces<IReadOnlyList<ProjectContactOption>>(StatusCodes.Status200OK)
            .ProducesValidationProblem();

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
                .Select(mall => new ProjectMallOption(mall.Id, mall.Name, mall.Code, mall.City))
                .ToListAsync(ct))
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects)
            .WithName("GetProjectMallOptions");
    }
}

public sealed record ProjectBrandOption(Guid Id, string Name, string Code);
public sealed record ProjectMallOption(Guid Id, string Name, string Code, string City);
