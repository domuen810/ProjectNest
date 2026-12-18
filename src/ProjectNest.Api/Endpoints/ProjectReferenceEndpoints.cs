using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Antiforgery;
using ProjectNest.Domain.Contacts;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class ProjectReferenceEndpoints
{
    public sealed record ContactInput(Guid? BrandId, Guid? MallId, string Name, string? Position, string? Phone, string? Email);

    public static void MapProjectReferenceEndpoints(this WebApplication app)
    {
        app.MapPost("/api/contacts", async Task<IResult> (ContactInput input, HttpContext http,
            IAntiforgery tokens, ProjectNestDbContext db, CancellationToken ct) =>
        {
            if (!await tokens.IsRequestValidAsync(http)) return Results.BadRequest();
            if (input.BrandId.HasValue == input.MallId.HasValue || string.IsNullOrWhiteSpace(input.Name) ||
                (input.BrandId.HasValue && !await db.Brands.AnyAsync(b => b.Id == input.BrandId && b.IsActive, ct)) ||
                (input.MallId.HasValue && !await db.Malls.AnyAsync(m => m.Id == input.MallId && m.IsActive, ct)))
                return Results.Problem("Enter a name and select one active brand or mall.", statusCode: 400);
            var contact = new SavedContact(input.BrandId, input.MallId, input.Name, input.Position, input.Phone, input.Email);
            db.SavedContacts.Add(contact);
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { contact.Id });
        }).RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory);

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
