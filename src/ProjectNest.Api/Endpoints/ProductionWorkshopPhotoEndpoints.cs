using System.Globalization;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Files;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Production;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Api.Endpoints;

public static partial class WorkflowEndpoints
{
    private const long MaxWorkshopPhotoBytes = 10 * 1024 * 1024;
    private const int MaxReworkPhotos = 5;
    private const long MaxReworkPhotoBytes = 25 * 1024 * 1024;

    private sealed record WorkshopPhotoUpload(IFormFile File, string Name, string Extension, string ContentType);

    private static void MapWorkshopPhotoUpload(RouteGroupBuilder group)
    {
        group.MapPost("/production/{orderId:guid}/workshops/{progressId:guid}/photos", async Task<IResult> (
            Guid projectId, Guid orderId, Guid progressId, HttpRequest request, ClaimsPrincipal principal,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            if (!request.HasFormContentType) return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
            var form = await request.ReadFormAsync(ct);
            if (form.Files.Count != 1 || form.Files.GetFile("file") is not { Length: > 0 and <= MaxWorkshopPhotoBytes } photo)
                return Invalid("Select one image up to 10 MB.");
            if (!DateTimeOffset.TryParse(form["updatedAt"], CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal, out var updatedAt))
                return Invalid("Reload the order before uploading.");
            var storageKeys = new List<string>();
            try
            {
                return await Write(projectId, UpdateWorkshopPermission, principal, db, ct, async (_, actor) =>
                {
                    var order = await db.ProductionOrders.SingleOrDefaultAsync(x => x.Id == orderId && x.ProjectId == projectId, ct);
                    if (order is null) return Results.NotFound();
                    var trades = Workshop.ProductionTrades.ToArray();
                    var progress = await (from item in db.ProductionStageProgresses
                                          join workshop in db.Workshops on item.WorkshopId equals workshop.Id
                                          where item.Id == progressId && item.ProductionOrderId == orderId && trades.Contains(workshop.Name)
                                          select item).SingleOrDefaultAsync(ct);
                    if (progress is null) return Results.NotFound();
                    if (progress.ResponsibleUserId != actor) return Results.Forbid();
                    if (order.UpdatedAt != updatedAt.UtcDateTime) return Conflict("The order changed. Reload before uploading.");
                    if (order.Status != ProductionOrderStatus.InProduction ||
                        progress.Status is ProductionStageStatus.NotStarted or ProductionStageStatus.NotApplicable)
                        return Conflict("The workshop must have started on an active order.");

                    var upload = await ReadWorkshopPhoto(photo, ct);
                    if (upload is null) return Invalid("Select a valid JPEG, PNG, GIF or WebP photo.");
                    var file = await StoreWorkshopPhoto(db, storage, storageKeys, upload, progress.Id, ct);
                    order.RecordWorkshopChange(actor);
                    return Results.Ok(new { Id = file.Id });
                });
            }
            catch
            {
                foreach (var key in storageKeys) await storage.DeleteAsync(key, CancellationToken.None);
                throw;
            }
        });
    }

    private static void MapWorkshopReworkUpload(RouteGroupBuilder group)
    {
        group.MapPost("/production/{orderId:guid}/workshops/{progressId:guid}/rework", async Task<IResult> (
            Guid projectId, Guid orderId, Guid progressId, HttpRequest request, ClaimsPrincipal principal,
            ProjectNestDbContext db, IStoredFileStorage storage, CancellationToken ct) =>
        {
            if (!request.HasFormContentType) return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
            var form = await request.ReadFormAsync(ct);
            if (form.Files.Count is < 1 or > MaxReworkPhotos ||
                form.Files.Any(file => file.Name != "photos" || file.Length is <= 0 or > MaxWorkshopPhotoBytes) ||
                form.Files.Sum(file => file.Length) > MaxReworkPhotoBytes)
                return Invalid("Select up to 5 photos, up to 10 MB each and 25 MB total.");
            if (!DateTimeOffset.TryParse(form["updatedAt"], CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal, out var updatedAt))
                return Invalid("Reload the order before recording rework.");

            var storageKeys = new List<string>();
            try
            {
                return await Write(projectId, UpdateWorkshopPermission, principal, db, ct, async (_, actor) =>
                {
                    var order = await db.ProductionOrders.SingleOrDefaultAsync(order => order.Id == orderId && order.ProjectId == projectId, ct);
                    if (order is null) return Results.NotFound();
                    if (order.UpdatedAt != updatedAt.UtcDateTime) return Conflict("The order changed. Reload before making another change.");

                    var uploads = new List<WorkshopPhotoUpload>();
                    foreach (var photo in form.Files)
                    {
                        var upload = await ReadWorkshopPhoto(photo, ct);
                        if (upload is null) return Invalid("Select valid JPEG, PNG, GIF or WebP photos.");
                        uploads.Add(upload);
                    }

                    var change = new OrderChange("rework", null, progressId, form["reason"], form["note"], updatedAt.UtcDateTime);
                    return await ChangeWorkshop(db, order, change, actor, ct, async rework =>
                    {
                        foreach (var upload in uploads)
                            await StoreWorkshopPhoto(db, storage, storageKeys, upload, progressId, ct, rework.Id);
                    });
                });
            }
            catch
            {
                foreach (var key in storageKeys) await storage.DeleteAsync(key, CancellationToken.None);
                throw;
            }
        });
    }

    private static async Task<WorkshopPhotoUpload?> ReadWorkshopPhoto(IFormFile photo, CancellationToken ct)
    {
        var name = Path.GetFileName(photo.FileName.Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(name)) return null;
        var extension = Path.GetExtension(name).TrimStart('.').ToLowerInvariant();
        var contentType = await GetPhotoContentType(photo, extension, ct);
        return contentType is null ? null : new WorkshopPhotoUpload(photo, name, extension, contentType);
    }

    private static async Task<StoredFile> StoreWorkshopPhoto(ProjectNestDbContext db, IStoredFileStorage storage,
        List<string> storageKeys, WorkshopPhotoUpload upload, Guid progressId, CancellationToken ct, Guid? reworkId = null)
    {
        var storageKey = Guid.NewGuid().ToString("N");
        storageKeys.Add(storageKey);
        await using var stream = upload.File.OpenReadStream();
        await storage.StoreAsync(storageKey, stream, ct);
        var file = StoredFile.CreateWithoutUploadMetadata(upload.Name, upload.ContentType, upload.Extension, upload.File.Length, storageKey);
        db.StoredFiles.Add(file);
        db.ProductionWorkshopPhotos.Add(new ProductionWorkshopPhoto(progressId, file.Id, reworkId));
        return file;
    }

    private static async Task<string?> GetPhotoContentType(IFormFile photo, string extension, CancellationToken ct)
    {
        var bytes = new byte[12];
        await using var stream = photo.OpenReadStream();
        if (await stream.ReadAtLeastAsync(bytes, bytes.Length, false, ct) < bytes.Length)
            return null;
        return extension switch
        {
            "jpg" or "jpeg" when bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff => "image/jpeg",
            "png" when bytes.AsSpan(0, 8).SequenceEqual(new byte[] { 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a }) => "image/png",
            "gif" when bytes.AsSpan(0, 6).SequenceEqual("GIF87a"u8) || bytes.AsSpan(0, 6).SequenceEqual("GIF89a"u8) => "image/gif",
            "webp" when bytes.AsSpan(0, 4).SequenceEqual("RIFF"u8) && bytes.AsSpan(8, 4).SequenceEqual("WEBP"u8) => "image/webp",
            _ => null
        };
    }
}
