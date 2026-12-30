using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using ProjectNest.Application.Files;
using ProjectNest.Domain.Contacts;
using ProjectNest.Domain.Files;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ProjectNest.Domain.Brands;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Malls;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static class DirectoryEndpoints
{
    public static void MapDirectoryEndpoints(this WebApplication app)
    {
        var brands = app.MapGroup("/api/brands").RequireAuthorization(SystemRoleCatalog.Permissions.ViewDirectory);
        brands.MapGet("", (ProjectNestDbContext db, CancellationToken ct) => Brands(db).ToListAsync(ct));
        brands.MapGet("/{id:guid}", async (Guid id, ProjectNestDbContext db, CancellationToken ct) =>
            await Brands(db, id).SingleOrDefaultAsync(ct) is { } row ? Results.Ok(row) : Results.NotFound());

        var malls = app.MapGroup("/api/malls").RequireAuthorization(SystemRoleCatalog.Permissions.ViewDirectory);
        malls.MapGet("", (ProjectNestDbContext db, CancellationToken ct) => Malls(db).ToListAsync(ct));
        malls.MapGet("/{id:guid}", async (Guid id, ProjectNestDbContext db, CancellationToken ct) =>
            await Malls(db, id).SingleOrDefaultAsync(ct) is { } row ? Results.Ok(row) : Results.NotFound());

        var brandWrites = brands.MapGroup("").RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory)
            .AddEndpointFilter(HandleValidation);
        var mallWrites = malls.MapGroup("").RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory)
            .AddEndpointFilter(HandleValidation);
        brandWrites.MapPost("", async (BrandRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var brand = new Brand(input.Name, input.Code);
            db.Brands.Add(brand);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/brands/{brand.Id}", brand);
        });
        mallWrites.MapPost("", async (MallRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var mall = new Mall(input.Name, input.Code, input.City, input.Address, input.SiteAccess);
            db.Malls.Add(mall);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/malls/{mall.Id}", mall);
        });
        brandWrites.MapPut("/{id:guid}", async (Guid id, BrandRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var brand = await db.Brands.FromSql($"SELECT * FROM \"Brands\" WHERE \"Id\" = {id} FOR UPDATE")
                .SingleOrDefaultAsync(ct);
            if (brand is null) return Results.NotFound();
            var oldCode = brand.Code;
            brand.ChangeCode(input.Code);
            brand.Rename(input.Name);
            if (brand.Code != oldCode)
            {
                var stores = await (from store in db.Stores
                                    join mall in db.Malls on store.MallId equals mall.Id
                                    where store.BrandId == brand.Id
                                    select new { Store = store, Mall = mall }).ToListAsync(ct);
                foreach (var entry in stores)
                    entry.Store.RefreshCode(brand, entry.Mall);
            }
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Results.NoContent();
        });
        mallWrites.MapPut("/{id:guid}", async (Guid id, MallRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            var mall = await db.Malls.FromSql($"SELECT * FROM \"Malls\" WHERE \"Id\" = {id} FOR UPDATE")
                .SingleOrDefaultAsync(ct);
            if (mall is null) return Results.NotFound();
            mall.ChangeCode(input.Code, (await Malls(db, id).SingleAsync(ct)).CodeLocked);
            mall.Rename(input.Name);
            mall.UpdateLocation(input.City, input.Address, input.SiteAccess);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Results.NoContent();
        });

        app.MapGet("/api/directory/antiforgery", (HttpContext http, IAntiforgery antiforgery) =>
            new { requestToken = antiforgery.GetAndStoreTokens(http).RequestToken })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageDirectory);
        MapResources(brands, brandWrites, true);
        MapResources(malls, mallWrites, false);

        brandWrites.MapPut("/{id:guid}/status", async (Guid id, ActivationRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var brand = await db.Brands.SingleOrDefaultAsync(b => b.Id == id, ct);
            if (brand is null) return Results.NotFound();
            if (input.IsActive) brand.Reactivate(); else brand.Deactivate();
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });
        mallWrites.MapPut("/{id:guid}/status", async (Guid id, ActivationRequest input, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var mall = await db.Malls.SingleOrDefaultAsync(m => m.Id == id, ct);
            if (mall is null) return Results.NotFound();
            if (input.IsActive) mall.Reactivate(); else mall.Deactivate();
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });
    }

    private static void MapResources(RouteGroupBuilder reads, RouteGroupBuilder writes, bool isBrand)
    {
        reads.MapGet("/{id:guid}/resources", async (Guid id, ProjectNestDbContext db, CancellationToken ct) =>
        {
            var contacts = await db.SavedContacts.AsNoTracking()
                .Where(c => isBrand ? c.BrandId == id : c.MallId == id)
                .OrderBy(c => c.Name).Select(c => new { c.Name, c.Position, c.Email, c.Phone, c.IsActive }).ToListAsync(ct);
            var files = await db.DirectoryFiles.AsNoTracking()
                .Where(f => isBrand ? f.BrandId == id : f.MallId == id)
                .Select(f => new { f.StoredFile.Id, f.StoredFile.OriginalFileName, f.StoredFile.FileSize }).ToListAsync(ct);
            var stores = await db.Stores.AsNoTracking().Where(s => isBrand ? s.BrandId == id : s.MallId == id)
                .OrderBy(s => s.StoreCode).Select(s => s.StoreCode).ToListAsync(ct);
            return Results.Ok(new { contacts, files, stores });
        });

        reads.MapGet("/{id:guid}/files/{fileId:guid}", async Task<IResult> (Guid id, Guid fileId,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            var file = await db.DirectoryFiles.AsNoTracking()
                .Where(f => f.StoredFileId == fileId && (isBrand ? f.BrandId == id : f.MallId == id))
                .Select(f => f.StoredFile).SingleOrDefaultAsync(ct);
            if (file is null) return Results.NotFound();
            return Results.File(await storage.OpenReadAsync(file.StorageKey, ct), "application/octet-stream", file.OriginalFileName);
        });

        writes.MapPost("/with-resources", async Task<IResult> (
            [FromForm] string payload, IFormFileCollection files, ClaimsPrincipal user,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            if (!Guid.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier), out var actor)) return Results.Unauthorized();
            DirectoryForm? input;
            try { input = JsonSerializer.Deserialize<DirectoryForm>(payload, JsonSerializerOptions.Web); }
            catch (JsonException) { return Results.BadRequest(new { message = "Invalid directory form." }); }
            if (input is null) return Results.BadRequest();

            var brand = isBrand ? new Brand(input.Name, input.Code) : null;
            var mall = isBrand ? null : new Mall(input.Name, input.Code, input.City!, input.Address!, input.SiteAccess);
            if (brand != null) db.Brands.Add(brand);
            else db.Malls.Add(mall!);
            foreach (var contact in input.Contacts ?? [])
            {
                if (contact is null) throw new ArgumentException("Contact name is required.");
                db.SavedContacts.Add(new SavedContact(brand?.Id, mall?.Id, contact.Name, contact.Position, contact.Phone, contact.Email));
            }

            var uploaded = new List<string>();
            try
            {
                foreach (var file in files)
                {
                    var name = Path.GetFileName(file.FileName.Replace('\\', '/'));
                    var extension = Path.GetExtension(name).ToLowerInvariant();
                    if (extension is not (".pdf" or ".dwg" or ".xlsx") && !(isBrand && extension == ".zip"))
                        throw new ArgumentException("Unsupported file type.", nameof(files));
                    if (file.Length is <= 0 or > 50 * 1024 * 1024)
                        throw new ArgumentException("Choose a non-empty file up to 50 MB.", nameof(files));
                    var key = Guid.NewGuid().ToString("N");
                    await using var stream = file.OpenReadStream();
                    await storage.StoreAsync(key, stream, ct);
                    uploaded.Add(key);
                    var stored = new StoredFile(name, string.IsNullOrWhiteSpace(file.ContentType) ?
                        "application/octet-stream" : file.ContentType, extension[1..], file.Length, key, actor);
                    db.DirectoryFiles.Add(new DirectoryFile(brand?.Id, mall?.Id, stored));
                }
                // One EF transaction covers the owner, contacts, metadata and relationships.
                await db.SaveChangesAsync(ct);
            }
            catch
            {
                foreach (var key in uploaded) await storage.DeleteAsync(key, CancellationToken.None);
                throw;
            }
            return brand != null ? Results.Created($"/api/brands/{brand.Id}", brand)
                : Results.Created($"/api/malls/{mall!.Id}", mall);
        }).WithMetadata(new RequestSizeLimitAttribute(134217728));
    }

    private sealed record DirectoryForm(string Name, string Code, string? City, string? Address,
        string? SiteAccess, ContactForm[]? Contacts);
    private sealed record ContactForm(string Name, string? Position, string? Phone, string? Email);

    private static IQueryable<BrandResponse> Brands(ProjectNestDbContext db, Guid? id = null) =>
        db.Brands.AsNoTracking().Where(b => id == null || b.Id == id).OrderBy(b => b.Name)
            .Select(b => new BrandResponse(b.Id, b.Name, b.Code, b.IsActive, b.CreatedAt, b.UpdatedAt, false));

    private static IQueryable<MallResponse> Malls(ProjectNestDbContext db, Guid? id = null) =>
        db.Malls.AsNoTracking().Where(m => id == null || m.Id == id).OrderBy(m => m.Name).ThenBy(m => m.City)
            .Select(m => new MallResponse(m.Id, m.Name, m.Code, m.City, m.Address, m.SiteAccess, m.IsActive, m.CreatedAt, m.UpdatedAt,
                db.Stores.Any(s => s.MallId == m.Id) || db.SavedContacts.Any(c => c.MallId == m.Id)));

    private static async ValueTask<object?> HandleValidation(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        try { return await next(context); }
        catch (ArgumentException ex)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]> { [ex.ParamName ?? "request"] = [ex.Message] });
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            { SqlState: PostgresErrorCodes.UniqueViolation } conflict)
        {
            var message = conflict.ConstraintName switch
            {
                "IX_Brands_Code" => "This Brand Code is already in use.",
                "IX_Malls_Code" => "This Mall Code is already in use.",
                "IX_Brands_NormalizedName" => "This Brand Name is already in use.",
                "IX_Stores_StoreCode" => "This Brand Code would duplicate an existing Store Code.",
                _ => "This Mall Name is already in use in that city."
            };
            return Results.Conflict(new { message });
        }
    }
}

public sealed record BrandRequest(string Name, string Code);
public sealed record MallRequest(string Name, string Code, string City, string Address, string? SiteAccess = null);
public sealed record ActivationRequest([property: System.Text.Json.Serialization.JsonRequired] bool IsActive);
public sealed record BrandResponse(Guid Id, string Name, string Code, bool IsActive, DateTime CreatedAt,
    DateTime UpdatedAt, bool CodeLocked);
public sealed record MallResponse(Guid Id, string Name, string Code, string City, string Address, string? SiteAccess, bool IsActive,
    DateTime CreatedAt, DateTime UpdatedAt, bool CodeLocked);
