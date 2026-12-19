using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Antiforgery;
using ProjectNest.Application.Contacts;
using Microsoft.AspNetCore.Mvc;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class ProjectReferenceEndpoints
{
    public sealed record ContactStatus(bool? IsActive);

    public static void MapProjectReferenceEndpoints(this WebApplication app)
    {
        var writes = app.MapGroup("/api/contacts").RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory);
        writes.AddEndpointFilter(async (context, next) =>
        {
            var tokens = context.HttpContext.RequestServices.GetRequiredService<IAntiforgery>();
            if (!await tokens.IsRequestValidAsync(context.HttpContext))
                return Results.Problem("Refresh the page and try again.", statusCode: 400);
            try { return await next(context); }
            catch (ArgumentException ex) { return Results.Problem(ex.Message, statusCode: 400); }
        });
        writes.MapPost("", async (ContactInput input, [FromServices] IContactService service, CancellationToken ct) =>
        {
            var contact = await service.CreateAsync(input, ct);
            return Results.Ok(new { contact.Id });
        });
        writes.MapPut("/{id:guid}", async Task<IResult> (Guid id, ContactDetails input,
            [FromServices] IContactService service, CancellationToken ct) =>
            await service.UpdateAsync(id, input, ct) is { } contact ? Results.Ok(contact) : Results.NotFound());
        writes.MapPut("/{id:guid}/status", async Task<IResult> (Guid id, ContactStatus input,
            [FromServices] IContactService service, CancellationToken ct) =>
        {
            if (input.IsActive is not bool active) return Results.BadRequest();
            return await service.SetActiveAsync(id, active, ct) is { } contact ? Results.Ok(contact) : Results.NotFound();
        });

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
                    contact.Id, contact.BrandId, contact.MallId, contact.Name, contact.Position, contact.Phone, contact.Email, contact.IsActive,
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
