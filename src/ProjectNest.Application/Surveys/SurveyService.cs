using ProjectNest.Application.Files;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Application.Surveys;

public sealed class SurveyService(
    ISurveyRepository repository,
    IStoredFileStorage fileStorage) : ISurveyService
{
    public async Task<SurveyWorkspaceView> GetWorkspaceAsync(
        SurveyWorkspaceFilter filter,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var surveyType = ParseOptionalEnum<SurveyType>(filter.SurveyType, "surveyType");
        var status = ParseOptionalEnum<SurveyWorkOrderStatus>(filter.Status, "status");

        if (filter.ProjectId.HasValue)
        {
            await EnsureProjectAccessAsync(
                filter.ProjectId.Value,
                userId,
                canManageAllProjects,
                cancellationToken);
        }

        var projects = await repository.GetProjectOptionsAsync(
            userId,
            canManageAllProjects,
            cancellationToken);
        var workOrders = await repository.GetWorkOrdersAsync(
            filter.ProjectId,
            surveyType,
            status,
            NormalizeSearch(filter.Search),
            userId,
            canManageAllProjects,
            cancellationToken);

        return new SurveyWorkspaceView(projects, workOrders)
        {
            PersonnelNames = await repository.GetPersonnelNamesAsync(cancellationToken)
        };
    }

    public async Task<SurveyWorkspaceRecord> GetWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        return await GetWorkOrderViewAsync(workOrderId, cancellationToken);
    }

    public async Task<SurveyWorkspaceRecord> CreateWorkOrderAsync(
        Guid projectId,
        string surveyType,
        DateOnly? plannedSurveyDate,
        string? notes,
        DateOnly firstVisitPlannedDate,
        IReadOnlyList<SurveyPersonnelInput> firstVisitPersonnel,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        await EnsureProjectAccessAsync(
            projectId,
            userId,
            canManageAllProjects,
            cancellationToken);
        await EnsureUserExistsAsync(userId, cancellationToken);

        var parsedSurveyType = ParseEnum<SurveyType>(surveyType, "surveyType");
        if (await repository.HasUnfinishedWorkOrderAsync(projectId, cancellationToken))
        {
            throw new SurveyConflictException(
                "This project already has an unfinished survey work order.");
        }

        var surveyNumber = await repository.GetNextSurveyNumberAsync(
            projectId,
            cancellationToken);
        var workOrder = RunDomainAction(
            () => new SurveyWorkOrder(
                projectId,
                surveyNumber,
                parsedSurveyType,
                plannedSurveyDate,
                userId,
                notes),
            "request");

        var firstVisit = CreateVisit(
            workOrder.Id,
            firstVisitPlannedDate,
            firstVisitPersonnel,
            parsedSurveyType);
        RunDomainAction(() => workOrder.AddVisit(firstVisit), "firstVisit");

        repository.Add(workOrder);
        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    public async Task DeleteWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var order = await GetAuthorizedWorkOrderAsync(workOrderId, userId, canManageAllProjects, cancellationToken);
        repository.Remove(order);
        await repository.SaveChangesAsync(cancellationToken);
    }

    public async Task<SurveyWorkspaceRecord> UpdateWorkOrderAsync(
        Guid workOrderId,
        DateOnly? plannedSurveyDate,
        string? notes,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);

        RunDomainAction(() =>
        {
            if (workOrder.PlannedSurveyDate != plannedSurveyDate)
            {
                workOrder.ChangePlannedSurveyDate(plannedSurveyDate, userId);
            }

            workOrder.UpdateNotes(notes, userId);
        }, "request");

        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    public Task<SurveyWorkspaceRecord> StartWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken) =>
        ChangeWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            order => order.Start(userId),
            cancellationToken);

    public Task<SurveyWorkspaceRecord> CompleteWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false) =>
        CompleteWorkOrderAfterVisitsAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken,
            canOverrideResponsibleDesigner);

    public Task<SurveyWorkspaceRecord> PauseWorkOrderAsync(
        Guid workOrderId, Guid userId, bool canManageAllProjects, CancellationToken cancellationToken) =>
        ChangeWorkOrderAsync(
            workOrderId, userId, canManageAllProjects,
            order => order.Pause(userId), cancellationToken);

    public Task<SurveyWorkspaceRecord> ResumeWorkOrderAsync(
        Guid workOrderId, Guid userId, bool canManageAllProjects, CancellationToken cancellationToken) =>
        ChangeWorkOrderAsync(
            workOrderId, userId, canManageAllProjects,
            order => order.Resume(userId), cancellationToken);

    public Task<SurveyWorkspaceRecord> CancelWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken) =>
        ChangeWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            order => order.Cancel(userId),
            cancellationToken);

    public async Task<SurveyWorkspaceRecord> CreateVisitAsync(
        Guid workOrderId,
        string surveyType,
        DateOnly plannedDate,
        IReadOnlyList<SurveyPersonnelInput> personnel,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);

        var visit = CreateVisit(
            workOrder.Id, plannedDate, personnel, ParseEnum<SurveyType>(surveyType, "surveyType"));
        RunDomainAction(() =>
        {
            workOrder.AddVisit(visit);
            workOrder.RecordVisitChange(userId);
        });
        repository.Add(visit);
        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    public async Task<SurveyWorkspaceRecord> UpdateVisitAsync(
        Guid workOrderId,
        Guid visitId,
        UpdateSurveyVisitCommand command,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        var visit = GetVisit(workOrder, visitId);
        RunDomainAction(workOrder.RequireActive);
        if (command.Personnel is null)
        {
            throw new SurveyValidationException(
                "personnel",
                "Survey personnel is required.");
        }

        RunDomainAction(() =>
        {
            if (visit.PlannedDate != command.PlannedDate)
            {
                visit.ChangePlannedDate(command.PlannedDate);
            }

            if (command.ActualVisitDate is { } actualVisitDate)
            {
                if (visit.ActualVisitDate != actualVisitDate)
                {
                    visit.RecordActualVisitDate(actualVisitDate);
                }
            }

            visit.SetPersonnel(command.Personnel
                .Select(person => new SurveyPersonnel(person.Name, person.Phone)));
            visit.UpdateFindingsAndNotes(command.Findings, command.Notes);
            workOrder.RecordVisitChange(userId);
        });

        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    public Task<SurveyWorkspaceRecord> StartVisitAsync(
        Guid workOrderId,
        Guid visitId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken) =>
        ChangeVisitAsync(
            workOrderId,
            visitId,
            userId,
            canManageAllProjects,
            (order, visit) =>
            {
                order.RequireCurrentVisit(visit);
                visit.Start();
            },
            cancellationToken);

    public Task<SurveyWorkspaceRecord> CancelVisitAsync(
        Guid workOrderId,
        Guid visitId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken) =>
        ChangeVisitAsync(
            workOrderId,
            visitId,
            userId,
            canManageAllProjects,
            (_, visit) => visit.Cancel(),
            cancellationToken);

    public async Task<SurveyWorkspaceRecord> ConfirmVisitAsync(
        Guid workOrderId,
        Guid visitId,
        bool hasMeasurementResult,
        string? noResultReason,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        var visit = GetVisit(workOrder, visitId);
        RunDomainAction(workOrder.RequireActive);
        var jobPositionCode = await repository.GetJobPositionCodeAsync(
            userId,
            cancellationToken);

        if (!canOverrideResponsibleDesigner &&
            (!string.Equals(jobPositionCode, "DESIGNER", StringComparison.Ordinal) ||
            !await repository.HasActiveProjectAssignmentAsync(
                workOrder.ProjectId,
                userId,
                cancellationToken)))
        {
            throw new SurveyForbiddenException(
                "Only the project's assigned responsible Designer can confirm a survey visit.");
        }

        RunDomainAction(() =>
        {
            workOrder.RequireCurrentVisit(visit);
            if (hasMeasurementResult)
            {
                visit.ConfirmWithMeasurementResult(userId);
            }
            else
            {
                visit.ConfirmWithoutResult(noResultReason ?? string.Empty, userId);
            }

            if (workOrder.Status == SurveyWorkOrderStatus.Planned)
            {
                workOrder.Start(userId);
            }
            else
            {
                workOrder.RecordVisitChange(userId);
            }
        });

        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    public Task<SurveyWorkspaceRecord> UploadVisitFileAsync(
        Guid workOrderId,
        Guid visitId,
        SurveyFileCategory category,
        SurveyUploadedFile file,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken) =>
        UploadFileAsync(
            workOrderId,
            visitId,
            file,
            userId,
            canManageAllProjects,
            (_, visit, storedFile) => repository.Add(visit!.AddFile(storedFile, category)),
            cancellationToken);

    public Task<SurveyWorkspaceRecord> UploadVisitReportAsync(
        Guid workOrderId,
        Guid visitId,
        SurveyUploadedFile file,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken) =>
        UploadFileAsync(
            workOrderId,
            visitId,
            file,
            userId,
            canManageAllProjects,
            (_, visit, storedFile) => visit!.AttachVisitReport(storedFile),
            cancellationToken);

    public async Task<SurveyWorkspaceRecord> UploadFinalReportAsync(
        Guid workOrderId,
        SurveyUploadedFile file,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner = false)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId, userId, canManageAllProjects, cancellationToken);
        await EnsureResponsibleDesignerAsync(workOrder, userId, cancellationToken, canOverrideResponsibleDesigner);
        return await UploadFileAsync(
            workOrderId,
            null,
            file,
            userId,
            canManageAllProjects,
            (workOrder, _, storedFile) => workOrder.AttachFinalSurveyReport(storedFile, userId),
            cancellationToken);
    }

    public async Task<SurveyFileDownload> DownloadFileAsync(
        Guid storedFileId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var associations = await repository.GetFileAssociationsAsync(
            storedFileId,
            cancellationToken);
        if (associations.Count == 0)
        {
            throw new SurveyNotFoundException("The survey file does not exist.");
        }

        if (!canManageAllProjects)
        {
            var hasAccessibleAssociation = false;
            foreach (var association in associations)
            {
                if (await repository.HasActiveProjectAssignmentAsync(
                        association.ProjectId,
                        userId,
                        cancellationToken))
                {
                    hasAccessibleAssociation = true;
                    break;
                }
            }

            if (!hasAccessibleAssociation)
            {
                throw new SurveyForbiddenException(
                    "You are not assigned to a project associated with this survey file.");
            }
        }

        var file = associations[0].File;
        var content = await fileStorage.OpenReadAsync(file.StorageKey, cancellationToken);
        return new SurveyFileDownload(file.OriginalFileName, file.ContentType, content);
    }

    private async Task<SurveyWorkspaceRecord> ChangeWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        Action<SurveyWorkOrder> change,
        CancellationToken cancellationToken)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        RunDomainAction(() => change(workOrder));
        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    private async Task<SurveyWorkspaceRecord> CompleteWorkOrderAfterVisitsAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        await EnsureResponsibleDesignerAsync(workOrder, userId, cancellationToken, canOverrideResponsibleDesigner);

        if (workOrder.Visits.Count == 0 ||
            workOrder.Visits.Any(visit =>
                visit.Status is SurveyVisitStatus.Planned or SurveyVisitStatus.InProgress))
        {
            throw new SurveyValidationException(
                "status",
                "A survey work order can be completed only after all visits are completed or cancelled.");
        }

        RunDomainAction(() => workOrder.Complete(userId));
        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    private async Task<SurveyWorkspaceRecord> ChangeVisitAsync(
        Guid workOrderId,
        Guid visitId,
        Guid userId,
        bool canManageAllProjects,
        Action<SurveyWorkOrder, SurveyVisit> change,
        CancellationToken cancellationToken)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        var visit = GetVisit(workOrder, visitId);
        RunDomainAction(workOrder.RequireActive);
        RunDomainAction(() =>
        {
            change(workOrder, visit);
            workOrder.RecordVisitChange(userId);
        });
        await repository.SaveChangesAsync(cancellationToken);
        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    private async Task<SurveyWorkspaceRecord> UploadFileAsync(
        Guid workOrderId,
        Guid? visitId,
        SurveyUploadedFile upload,
        Guid userId,
        bool canManageAllProjects,
        Action<SurveyWorkOrder, SurveyVisit?, StoredFile> attach,
        CancellationToken cancellationToken)
    {
        var workOrder = await GetAuthorizedWorkOrderAsync(
            workOrderId,
            userId,
            canManageAllProjects,
            cancellationToken);
        var visit = visitId.HasValue ? GetVisit(workOrder, visitId.Value) : null;
        var fileName = Path.GetFileName(upload.OriginalFileName.Replace('\\', '/'));
        if (string.IsNullOrWhiteSpace(fileName))
        {
            throw new SurveyValidationException("file", "A file name is required.");
        }

        if (string.IsNullOrWhiteSpace(upload.FileExtension))
        {
            throw new SurveyValidationException(
                "file",
                "The uploaded file must have a file extension.");
        }

        if (upload.Content is null)
        {
            throw new SurveyValidationException("file", "A file is required.");
        }

        var storedFile = RunDomainAction(
            () => new StoredFile(
                fileName,
                upload.ContentType,
                upload.FileExtension,
                upload.FileSize,
                Guid.NewGuid().ToString("N"),
                userId),
            "file");

        await fileStorage.StoreAsync(storedFile.StorageKey, upload.Content, cancellationToken);
        try
        {
            repository.Add(storedFile);
            RunDomainAction(() => attach(workOrder, visit, storedFile));
            if (visit is not null)
            {
                workOrder.RecordVisitChange(userId);
            }
            await repository.SaveChangesAsync(cancellationToken);
        }
        catch (Exception saveException)
        {
            try
            {
                await fileStorage.DeleteAsync(storedFile.StorageKey, CancellationToken.None);
            }
            catch (Exception cleanupException)
            {
                throw new AggregateException(
                    "Survey metadata could not be saved and the stored file could not be cleaned up.",
                    saveException,
                    cleanupException);
            }

            throw;
        }

        return await GetWorkOrderViewAsync(workOrder.Id, cancellationToken);
    }

    private async Task<SurveyWorkOrder> GetAuthorizedWorkOrderAsync(
        Guid workOrderId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var workOrder = await repository.GetWorkOrderForUpdateAsync(
            workOrderId,
            cancellationToken);
        if (workOrder is null)
        {
            throw new SurveyNotFoundException("The survey work order does not exist.");
        }

        await EnsureProjectAccessAsync(
            workOrder.ProjectId,
            userId,
            canManageAllProjects,
            cancellationToken);
        return workOrder;
    }

    private async Task EnsureProjectAccessAsync(
        Guid projectId,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        if (!await repository.ProjectExistsAsync(projectId, cancellationToken))
        {
            throw new SurveyNotFoundException("The project does not exist.");
        }

        if (!canManageAllProjects &&
            !await repository.HasActiveProjectAssignmentAsync(
                projectId,
                userId,
                cancellationToken))
        {
            throw new SurveyForbiddenException(
                "You are not assigned to this project.");
        }
    }

    private async Task EnsureUserExistsAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        if (!await repository.IsActiveUserAsync(userId, cancellationToken))
        {
            throw new SurveyForbiddenException(
                "The authenticated user is not an active ProjectNest user.");
        }

    }

    private async Task EnsureResponsibleDesignerAsync(
        SurveyWorkOrder workOrder,
        Guid userId,
        CancellationToken cancellationToken,
        bool canOverrideResponsibleDesigner)
    {
        if (canOverrideResponsibleDesigner)
        {
            return;
        }

        var jobPositionCode = await repository.GetJobPositionCodeAsync(userId, cancellationToken);
        if (!string.Equals(jobPositionCode, "DESIGNER", StringComparison.Ordinal) ||
            !await repository.HasActiveProjectAssignmentAsync(workOrder.ProjectId, userId, cancellationToken))
        {
            throw new SurveyForbiddenException(
                "Only the project's assigned responsible Designer can submit the final report or complete the survey work order.");
        }
    }

    private async Task<SurveyWorkspaceRecord> GetWorkOrderViewAsync(
        Guid workOrderId,
        CancellationToken cancellationToken) =>
        await repository.GetWorkOrderViewAsync(workOrderId, cancellationToken) ??
        throw new InvalidOperationException(
            "A saved survey work order could not be read back.");

    private static SurveyVisit GetVisit(SurveyWorkOrder workOrder, Guid visitId) =>
        workOrder.Visits.SingleOrDefault(visit => visit.Id == visitId) ??
        throw new SurveyNotFoundException(
            "The survey visit does not belong to this work order.");

    private static SurveyVisit CreateVisit(
        Guid workOrderId,
        DateOnly plannedDate,
        IReadOnlyList<SurveyPersonnelInput> personnel,
        SurveyType surveyType)
    {
        if (personnel is null || personnel.Count == 0)
        {
            throw new SurveyValidationException(
                "personnel",
                "At least one survey person is required for a visit.");
        }

        if (personnel.Any(person => person is null))
        {
            throw new SurveyValidationException(
                "personnel",
                "Survey personnel entries must not be empty.");
        }

        var visit = RunDomainAction(
            () => new SurveyVisit(workOrderId, plannedDate, surveyType),
            "plannedDate");
        var people = RunDomainAction(
            () => personnel
                .Select(person => new SurveyPersonnel(person.Name, person.Phone))
                .ToArray(),
            "personnel");
        RunDomainAction(() => visit.SetPersonnel(people), "personnel");
        return visit;
    }

    private static string? NormalizeSearch(string? search) =>
        string.IsNullOrWhiteSpace(search) ? null : search.Trim();

    private static TEnum ParseEnum<TEnum>(string value, string field)
        where TEnum : struct, Enum =>
        Enum.TryParse<TEnum>(value, ignoreCase: false, out var parsed) &&
        Enum.IsDefined(parsed)
            ? parsed
            : throw new SurveyValidationException(
                field,
                $"Select a valid {field}.");

    private static TEnum? ParseOptionalEnum<TEnum>(string? value, string field)
        where TEnum : struct, Enum =>
        string.IsNullOrWhiteSpace(value)
            ? null
            : ParseEnum<TEnum>(value, field);

    private static T RunDomainAction<T>(Func<T> action, string field)
    {
        try
        {
            return action();
        }
        catch (ArgumentException exception)
        {
            throw new SurveyValidationException(
                exception.ParamName ?? field,
                exception.Message);
        }
        catch (InvalidOperationException exception)
        {
            throw new SurveyConflictException(exception.Message);
        }
    }

    private static void RunDomainAction(Action action, string field = "request")
    {
        try
        {
            action();
        }
        catch (SurveyValidationException)
        {
            throw;
        }
        catch (ArgumentException exception)
        {
            throw new SurveyValidationException(
                exception.ParamName ?? field,
                exception.Message);
        }
        catch (InvalidOperationException exception)
        {
            throw new SurveyConflictException(exception.Message);
        }
    }
}
