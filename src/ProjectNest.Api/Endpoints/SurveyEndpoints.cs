using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Http.HttpResults;
using ProjectNest.Api.Authorization;
using ProjectNest.Application.Surveys;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Api.Endpoints;

public static class SurveyEndpoints
{
    public static void MapSurveyEndpoints(this WebApplication app)
    {
        bool CanOverrideResponsibleDesigner(ClaimsPrincipal principal) =>
            DevelopmentSurveyOverride.IsAllowed(
                app.Environment.IsDevelopment(),
                app.Configuration.GetValue<bool>("Development:AllowAdminSurveyOverride"),
                principal);

        var group = app.MapGroup("/api/surveys")
            .RequireAuthorization(SystemRoleCatalog.Permissions.ViewProjects);

        group.AddEndpointFilter(async (context, next) =>
        {
            var http = context.HttpContext;
            if (!HttpMethods.IsGet(http.Request.Method) &&
                !await http.RequestServices.GetRequiredService<IAntiforgery>().IsRequestValidAsync(http))
                return Results.Problem("Refresh the page and try again.", statusCode: 400);
            return await next(context);
        });

        group.MapGet(
                "/antiforgery",
                (HttpContext httpContext, IAntiforgery antiforgery) =>
                    TypedResults.Ok(new AntiforgeryTokenResponse(
                        antiforgery.GetAndStoreTokens(httpContext).RequestToken!)))
            .WithName("GetSurveyAntiforgeryToken")
            .WithSummary("Get a request token for survey changes")
            .Produces<AntiforgeryTokenResponse>();

        group.MapGet(
                "",
                async Task<Ok<SurveyWorkspaceView>> (
                    Guid? projectId,
                    string? surveyType,
                    string? status,
                    string? search,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    ISurveyRepository repository,
                    CancellationToken cancellationToken) =>
                {
                    var userId = GetUserId(principal);
                    var canManageAll = CanManageAllProjects(principal);
                    var result = await surveyService.GetWorkspaceAsync(
                        new SurveyWorkspaceFilter(projectId, surveyType, status, search),
                        userId,
                        true,
                        cancellationToken);
                    var manageableIds = canManageAll ? null :
                        (await repository.GetProjectOptionsAsync(userId, false, cancellationToken))
                            .Select(project => project.Id).ToHashSet();
                    return TypedResults.Ok(result with
                    {
                        Projects = result.Projects.Select(project => project with
                        {
                            CanManageSurveys = canManageAll || manageableIds!.Contains(project.Id)
                        }).ToArray(),
                        CanOverrideResponsibleDesigner = CanOverrideResponsibleDesigner(principal),
                        CanDeleteWorkOrders = canManageAll
                    });
                })
            .WithName("GetSurveyWorkspace")
            .WithSummary("List survey work orders and accessible projects")
            .Produces<SurveyWorkspaceView>();

        group.MapGet(
                "/work-orders/{workOrderId:guid}",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.GetWorkOrderAsync(
                        workOrderId,
                        GetUserId(principal),
                        true,
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("GetSurveyWorkOrder")
            .WithSummary("Retrieve a survey work order");

        group.MapPost(
                "/work-orders",
                async Task<Created<SurveyWorkspaceRecord>> (
                    CreateSurveyWorkOrderRequest request,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.CreateWorkOrderAsync(
                        request.ProjectId,
                        request.SurveyType,
                        request.PlannedSurveyDate,
                        request.Notes,
                        request.FirstVisitPlannedDate,
                        request.FirstVisitPersonnel,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Created(
                        $"/api/surveys/work-orders/{result.WorkOrder.Id}",
                        result);
                })
            .WithName("CreateSurveyWorkOrder")
            .WithSummary("Create a survey work order")
            .WithDescription(
                "Creates a work order and its first planned visit. The Project must have no non-cancelled survey work order.")
            .Produces<SurveyWorkspaceRecord>(StatusCodes.Status201Created)
            .ProducesValidationProblem();

        group.MapDelete(
                "/work-orders/{workOrderId:guid}",
                async Task<IResult> (
                    Guid workOrderId,
                    HttpContext http,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    await surveyService.DeleteWorkOrderAsync(
                        workOrderId, GetUserId(http.User), CanManageAllProjects(http.User), cancellationToken);
                    return TypedResults.NoContent();
                })
            .RequireAuthorization(SystemRoleCatalog.Permissions.ManageProjects)
            .WithName("DeleteSurveyWorkOrder")
            .WithSummary("Cancel an unstarted survey work order")
            .Produces(StatusCodes.Status204NoContent);

        group.MapPut(
                "/work-orders/{workOrderId:guid}",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    UpdateSurveyWorkOrderRequest request,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.UpdateWorkOrderAsync(
                        workOrderId,
                        request.PlannedSurveyDate,
                        request.Notes,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken,
                        request.FirstVisit);
                    return TypedResults.Ok(result);
                })
            .WithName("UpdateSurveyWorkOrder")
            .WithSummary("Update a planned survey work order")
            .ProducesValidationProblem();

        group.MapPost(
                "/work-orders/{workOrderId:guid}/start",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.StartWorkOrderAsync(
                        workOrderId,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("StartSurveyWorkOrder")
            .WithSummary("Start a planned survey work order");

        group.MapPost(
                "/work-orders/{workOrderId:guid}/pause",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId, ClaimsPrincipal principal,
                    ISurveyService surveyService, CancellationToken cancellationToken) =>
                    TypedResults.Ok(await surveyService.PauseWorkOrderAsync(
                        workOrderId, GetUserId(principal), CanManageAllProjects(principal), cancellationToken)))
            .WithName("PauseSurveyWorkOrder")
            .WithSummary("Pause a survey work order");

        group.MapPost(
                "/work-orders/{workOrderId:guid}/resume",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId, ClaimsPrincipal principal,
                    ISurveyService surveyService, CancellationToken cancellationToken) =>
                    TypedResults.Ok(await surveyService.ResumeWorkOrderAsync(
                        workOrderId, GetUserId(principal), CanManageAllProjects(principal), cancellationToken)))
            .WithName("ResumeSurveyWorkOrder")
            .WithSummary("Resume a survey work order to its previous status");

        group.MapPost(
                "/work-orders/{workOrderId:guid}/complete",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.CompleteWorkOrderAsync(
                        workOrderId,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken,
                        CanOverrideResponsibleDesigner(principal));
                    return TypedResults.Ok(result);
                })
            .WithName("CompleteSurveyWorkOrder")
            .WithSummary("Complete a survey work order");

        group.MapPost(
                "/work-orders/{workOrderId:guid}/cancel",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.CancelWorkOrderAsync(
                        workOrderId,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("CancelSurveyWorkOrder")
            .WithSummary("Cancel a survey work order");

        group.MapPost(
                "/work-orders/{workOrderId:guid}/visits",
                async Task<Created<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    CreateSurveyVisitRequest request,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.CreateVisitAsync(
                        workOrderId,
                        request.SurveyType,
                        request.PlannedDate,
                        request.Personnel,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Created(
                        $"/api/surveys/work-orders/{result.WorkOrder.Id}",
                        result);
                })
            .WithName("CreateSurveyVisit")
            .WithSummary("Add a planned visit to a survey work order")
            .WithDescription(
                "Creates a planned visit with its survey date and one or more survey personnel.")
            .ProducesValidationProblem();

        group.MapPut(
                "/work-orders/{workOrderId:guid}/visits/{visitId:guid}",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    Guid visitId,
                    UpdateSurveyVisitRequest request,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.UpdateVisitAsync(
                        workOrderId,
                        visitId,
                        new UpdateSurveyVisitCommand(
                            request.PlannedDate,
                            request.ActualVisitDate,
                            request.Personnel,
                            request.Findings,
                            request.Notes),
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("UpdateSurveyVisit")
            .WithSummary("Update survey visit details")
            .ProducesValidationProblem();

        group.MapPost(
                "/work-orders/{workOrderId:guid}/visits/{visitId:guid}/cancel",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    Guid visitId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.CancelVisitAsync(
                        workOrderId,
                        visitId,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("CancelSurveyVisit")
            .WithSummary("Cancel a survey visit");

        group.MapPost(
                "/work-orders/{workOrderId:guid}/visits/{visitId:guid}/confirm",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    Guid visitId,
                    ConfirmSurveyVisitRequest request,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.ConfirmVisitAsync(
                        workOrderId,
                        visitId,
                        request.HasMeasurementResult,
                        request.NoResultReason,
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken,
                        CanOverrideResponsibleDesigner(principal));
                    return TypedResults.Ok(result);
                })
            .WithName("ConfirmSurveyVisit")
            .WithSummary("Confirm the survey result as a Designer")
            .ProducesValidationProblem();

        group.MapPost(
                "/work-orders/{workOrderId:guid}/visits/{visitId:guid}/files/{category}",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    Guid visitId,
                    string category,
                    IFormFile file,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    if (!Enum.TryParse<SurveyFileCategory>(
                            category,
                            ignoreCase: false,
                            out var parsedCategory) ||
                        !Enum.IsDefined(parsedCategory))
                    {
                        throw new SurveyValidationException(
                            "category",
                            "Select a valid survey file category.");
                    }

                    await using var content = file.OpenReadStream();
                    var result = await surveyService.UploadVisitFileAsync(
                        workOrderId,
                        visitId,
                        parsedCategory,
                        ToUploadedFile(file, content),
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("UploadSurveyVisitFile")
            .WithSummary("Upload a source file for a survey visit")
            .Accepts<IFormFile>("multipart/form-data")
            .ProducesValidationProblem();

        group.MapPost(
                "/work-orders/{workOrderId:guid}/visits/{visitId:guid}/report",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    Guid visitId,
                    IFormFile file,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    await using var content = file.OpenReadStream();
                    var result = await surveyService.UploadVisitReportAsync(
                        workOrderId,
                        visitId,
                        ToUploadedFile(file, content),
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken);
                    return TypedResults.Ok(result);
                })
            .WithName("UploadSurveyVisitReport")
            .WithSummary("Upload a report for a survey visit")
            .Accepts<IFormFile>("multipart/form-data")
            .ProducesValidationProblem();

        group.MapPost(
                "/work-orders/{workOrderId:guid}/final-report",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    IFormFile file,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    await using var content = file.OpenReadStream();
                    var result = await surveyService.UploadFinalReportAsync(
                        workOrderId,
                        ToUploadedFile(file, content),
                        GetUserId(principal),
                        CanManageAllProjects(principal),
                        cancellationToken,
                        CanOverrideResponsibleDesigner(principal));
                    return TypedResults.Ok(result);
                })
            .WithName("UploadSurveyFinalReport")
            .WithSummary("Upload the final survey work order report")
            .Accepts<IFormFile>("multipart/form-data")
            .ProducesValidationProblem();

        group.MapDelete(
                "/work-orders/{workOrderId:guid}/files/{storedFileId:guid}",
                async Task<Ok<SurveyWorkspaceRecord>> (
                    Guid workOrderId,
                    Guid storedFileId,
                    Guid? visitId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var result = await surveyService.DeleteFileAsync(
                        workOrderId, visitId, storedFileId, GetUserId(principal),
                        CanManageAllProjects(principal), cancellationToken, CanOverrideResponsibleDesigner(principal));
                    return TypedResults.Ok(result);
                })
            .WithName("DeleteSurveyFile")
            .WithSummary("Remove a file from a survey visit or work order");

        group.MapGet(
                "/work-orders/{workOrderId:guid}/visits/{visitId:guid}/source-files/download",
                async Task<FileStreamHttpResult> (
                    Guid workOrderId,
                    Guid visitId,
                    string? category,
                    Guid[]? fileIds,
                    string? section,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var archive = await surveyService.DownloadVisitSourceFilesAsync(
                        workOrderId, visitId, category, GetUserId(principal), true, cancellationToken, fileIds, section);
                    return TypedResults.File(archive.Content, archive.ContentType, archive.OriginalFileName);
                })
            .WithName("DownloadSurveyVisitSourceFiles")
            .WithSummary("Download the requested source files for a survey visit")
            .Produces(StatusCodes.Status200OK, contentType: "application/zip")
            .Produces(StatusCodes.Status404NotFound)
            .ProducesValidationProblem();

        group.MapGet(
                "/files/{storedFileId:guid}/download",
                async Task<FileStreamHttpResult> (
                    Guid storedFileId,
                    ClaimsPrincipal principal,
                    ISurveyService surveyService,
                    CancellationToken cancellationToken) =>
                {
                    var file = await surveyService.DownloadFileAsync(
                        storedFileId,
                        GetUserId(principal),
                        true,
                        cancellationToken);
                    return TypedResults.File(
                        file.Content,
                        file.ContentType,
                        file.OriginalFileName);
                })
            .WithName("DownloadSurveyFile")
            .WithSummary("Download an authorized survey file")
            .Produces(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status403Forbidden)
            .Produces(StatusCodes.Status404NotFound);
    }

    private static Guid GetUserId(ClaimsPrincipal principal) =>
        Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
            ? userId
            : throw new InvalidOperationException(
                "The authenticated user does not have a valid identifier.");

    private static bool CanManageAllProjects(ClaimsPrincipal principal) =>
        principal.IsInRole(SystemRoleCatalog.AdminCode) ||
        principal.IsInRole(SystemRoleCatalog.ManagerCode);

    private static SurveyUploadedFile ToUploadedFile(IFormFile file, Stream content) =>
        new(
            file.FileName,
            string.IsNullOrWhiteSpace(file.ContentType)
                ? "application/octet-stream"
                : file.ContentType,
            Path.GetExtension(file.FileName),
            file.Length,
            content);
}

public sealed record AntiforgeryTokenResponse(string RequestToken);

public sealed record CreateSurveyWorkOrderRequest(
    Guid ProjectId,
    string SurveyType,
    DateOnly? PlannedSurveyDate,
    string? Notes,
    DateOnly FirstVisitPlannedDate,
    IReadOnlyList<SurveyPersonnelInput> FirstVisitPersonnel);

public sealed record UpdateSurveyWorkOrderRequest(
    DateOnly? PlannedSurveyDate,
    string? Notes,
    UpdateSurveyFirstVisitCommand? FirstVisit = null);

public sealed record CreateSurveyVisitRequest(
    string SurveyType,
    DateOnly PlannedDate,
    IReadOnlyList<SurveyPersonnelInput> Personnel);

public sealed record UpdateSurveyVisitRequest(
    DateOnly PlannedDate,
    DateOnly? ActualVisitDate,
    IReadOnlyList<SurveyPersonnelInput> Personnel,
    string? Findings,
    string? Notes);

public sealed record ConfirmSurveyVisitRequest(
    bool HasMeasurementResult,
    string? NoResultReason);
