using System.Data;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;
using ProjectNest.Application.Projects;
using ProjectNest.Application.Surveys;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Surveys;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Surveys;

public sealed class EfSurveyRepository(ProjectNestDbContext dbContext) : ISurveyRepository
{
    public async Task<IReadOnlyList<string>> GetPersonnelNamesAsync(CancellationToken cancellationToken) =>
        await dbContext.ProjectUsers.AsNoTracking()
            .Where(user => user.IsActive)
            .Select(user => user.Name)
            .Distinct()
            .OrderBy(name => name)
            .ToArrayAsync(cancellationToken);

    public async Task<IReadOnlyList<SurveyProjectOption>> GetProjectOptionsAsync(
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var projects = await (
            from project in AccessibleProjects(userId, canManageAllProjects)
            join store in dbContext.Stores.AsNoTracking()
                on project.StoreId equals store.Id
            join mall in dbContext.Malls.AsNoTracking()
                on store.MallId equals mall.Id
            orderby project.ProjectNumber
            select new SurveyProjectOption(
                project.Id,
                project.ProjectNumber,
                project.BrandNameSnapshot,
                project.MallNameSnapshot,
                project.ResponsibleDesignerId,
                project.OpeningDate,
                project.InitialArea,
                project.MeasuredArea,
                project.Floor,
                project.ShopNumber,
                project.MallContactName,
                project.MallContactPosition,
                project.MallContactPhone,
                project.MallContactEmail,
                mall.City,
                mall.Address,
                dbContext.SurveyWorkOrders.Any(workOrder =>
                    workOrder.ProjectId == project.Id &&
                    (workOrder.Status == SurveyWorkOrderStatus.Planned ||
                     workOrder.Status == SurveyWorkOrderStatus.InProgress ||
                     workOrder.Status == SurveyWorkOrderStatus.Paused)))
            {
                HasNonCancelledWorkOrder = dbContext.SurveyWorkOrders.Any(workOrder =>
                    workOrder.ProjectId == project.Id && workOrder.Status != SurveyWorkOrderStatus.Cancelled),
                ResponsibleDesignerName = dbContext.ProjectUsers
                    .Where(user => user.Id == project.ResponsibleDesignerId)
                    .Select(user => user.Name)
                    .SingleOrDefault()
            })
            .ToListAsync(cancellationToken);

        return projects;
    }

    public async Task<IReadOnlyList<SurveyWorkspaceRecord>> GetWorkOrdersAsync(
        Guid? projectId,
        SurveyType? surveyType,
        SurveyWorkOrderStatus? status,
        string? search,
        Guid userId,
        bool canManageAllProjects,
        CancellationToken cancellationToken)
    {
        var projectIds = AccessibleProjects(userId, canManageAllProjects).Select(project => project.Id);
        var query = dbContext.SurveyWorkOrders.AsNoTracking().Where(order => projectIds.Contains(order.ProjectId));

        if (projectId.HasValue)
        {
            query = query.Where(workOrder => workOrder.ProjectId == projectId.Value);
        }

        if (surveyType.HasValue)
        {
            query = query.Where(order =>
                (order.Visits.OrderByDescending(visit => visit.CreatedAt).ThenByDescending(visit => visit.Id)
                    .Select(visit => (SurveyType?)visit.SurveyType).FirstOrDefault() ?? order.SurveyType) == surveyType.Value);
        }

        if (status.HasValue)
        {
            query = query.Where(workOrder => workOrder.Status == status.Value);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var searchTerm = search.Trim().ToLowerInvariant();
            query = query.Where(workOrder =>
                (workOrder.Notes != null &&
                 workOrder.Notes.ToLower().Contains(searchTerm)) ||
                workOrder.Visits.Any(visit =>
                    (visit.Findings != null &&
                     visit.Findings.ToLower().Contains(searchTerm)) ||
                    (visit.Notes != null &&
                     visit.Notes.ToLower().Contains(searchTerm)) ||
                    visit.Personnel.Any(person =>
                        person.Name.ToLower().Contains(searchTerm) ||
                        person.Phone.ToLower().Contains(searchTerm))) ||
                dbContext.Projects.Any(project =>
                    project.Id == workOrder.ProjectId &&
                    (project.ProjectNumber.ToLower().Contains(searchTerm) ||
                     project.BrandNameSnapshot.ToLower().Contains(searchTerm) ||
                     project.MallNameSnapshot.ToLower().Contains(searchTerm))));
        }

        var workOrders = await WithSurveyDetails(query)
            .OrderByDescending(workOrder => workOrder.CreatedAt)
            .ThenByDescending(workOrder => workOrder.Id)
            .ToListAsync(cancellationToken);
        return await MapWorkOrdersAsync(workOrders, cancellationToken);
    }

    public async Task<SurveyWorkspaceRecord?> GetWorkOrderViewAsync(
        Guid workOrderId,
        CancellationToken cancellationToken)
    {
        var workOrder = await WithSurveyDetails(
                dbContext.SurveyWorkOrders
                    .AsNoTracking()
                    .Where(candidate => candidate.Id == workOrderId))
            .SingleOrDefaultAsync(cancellationToken);
        if (workOrder is null)
        {
            return null;
        }

        var records = await MapWorkOrdersAsync([workOrder], cancellationToken);
        return records.Single();
    }

    public Task<SurveyWorkOrder?> GetWorkOrderForUpdateAsync(
        Guid workOrderId,
        CancellationToken cancellationToken) =>
        WithSurveyDetails(
                dbContext.SurveyWorkOrders
                    .Where(candidate => candidate.Id == workOrderId))
            .SingleOrDefaultAsync(cancellationToken);

    public Task<bool> HasNonCancelledWorkOrderAsync(
        Guid projectId,
        CancellationToken cancellationToken) =>
        dbContext.SurveyWorkOrders.AnyAsync(
            order => order.ProjectId == projectId &&
                     order.Status != SurveyWorkOrderStatus.Cancelled,
            cancellationToken);

    public async Task StartDueVisitsAsync(DateOnly today, CancellationToken cancellationToken)
    {
        var orders = await dbContext.SurveyWorkOrders
            .Where(order => order.Status == SurveyWorkOrderStatus.Planned ||
                            order.Status == SurveyWorkOrderStatus.InProgress)
            .Where(order => !order.Visits.Any(visit => visit.Status == SurveyVisitStatus.InProgress))
            .Where(order => order.Visits
                .Where(visit => visit.Status == SurveyVisitStatus.Planned)
                .OrderBy(visit => visit.CreatedAt)
                .ThenBy(visit => visit.Id)
                .Select(visit => (DateOnly?)visit.PlannedDate)
                .FirstOrDefault() <= today)
            .Include(order => order.Visits)
            .AsSplitQuery()
            .ToListAsync(cancellationToken);

        foreach (var order in orders)
        {
            order.StartDueVisit(today);
        }

        await SaveChangesAsync(cancellationToken);
    }

    public async Task<int> GetNextSurveyNumberAsync(
        Guid projectId,
        CancellationToken cancellationToken)
    {
        var connection = dbContext.Database.GetDbConnection();
        var openedConnection = connection.State != ConnectionState.Open;
        if (openedConnection)
        {
            await connection.OpenAsync(cancellationToken);
        }

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = """
                INSERT INTO "SurveyWorkOrderNumberCounters" ("ProjectId", "LastIssuedNumber")
                VALUES (@projectId, 1)
                ON CONFLICT ("ProjectId") DO UPDATE
                SET "LastIssuedNumber" = "SurveyWorkOrderNumberCounters"."LastIssuedNumber" + 1
                RETURNING "LastIssuedNumber";
                """;
            command.Transaction = dbContext.Database.CurrentTransaction?.GetDbTransaction();
            var projectIdParameter = command.CreateParameter();
            projectIdParameter.ParameterName = "projectId";
            projectIdParameter.Value = projectId;
            command.Parameters.Add(projectIdParameter);

            var result = await command.ExecuteScalarAsync(cancellationToken);
            if (result is null or DBNull)
            {
                throw new InvalidOperationException(
                    "The next survey number could not be allocated.");
            }

            return Convert.ToInt32(result, CultureInfo.InvariantCulture);
        }
        finally
        {
            if (openedConnection)
            {
                await connection.CloseAsync();
            }
        }
    }

    public Task<bool> ProjectExistsAsync(
        Guid projectId,
        CancellationToken cancellationToken) =>
        dbContext.Projects.AnyAsync(project => project.Id == projectId, cancellationToken);

    public Task<bool> IsActiveUserAsync(
        Guid userId,
        CancellationToken cancellationToken) =>
        dbContext.ProjectUsers.AnyAsync(
            user => user.Id == userId && user.IsActive,
            cancellationToken);

    public Task<bool> HasActiveProjectAssignmentAsync(
        Guid projectId,
        Guid userId,
        CancellationToken cancellationToken) =>
        AccessibleProjects(userId, false).AnyAsync(project => project.Id == projectId, cancellationToken);

    public Task<bool> IsResponsibleDesignerAsync(Guid projectId, Guid userId, CancellationToken cancellationToken) =>
        dbContext.Projects.AnyAsync(project => project.Id == projectId && project.ResponsibleDesignerId == userId,
            cancellationToken);

    public Task<string?> GetJobPositionCodeAsync(
        Guid userId,
        CancellationToken cancellationToken) =>
        (from user in dbContext.ProjectUsers.AsNoTracking()
         join position in dbContext.JobPositions.AsNoTracking()
             on user.JobPositionId equals position.Id
         where user.Id == userId
         select position.Code)
        .SingleOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<SurveyFileAssociation>> GetFileAssociationsAsync(
        Guid storedFileId,
        CancellationToken cancellationToken)
    {
        var file = await dbContext.StoredFiles
            .AsNoTracking()
            .SingleOrDefaultAsync(candidate => candidate.Id == storedFileId, cancellationToken);
        if (file is null)
        {
            return [];
        }

        var visitFileProjectIds = await (
                from association in dbContext.SurveyVisitFiles.AsNoTracking()
                join visit in dbContext.SurveyVisits.AsNoTracking()
                    on association.SurveyVisitId equals visit.Id
                join workOrder in dbContext.SurveyWorkOrders.AsNoTracking()
                    on visit.SurveyWorkOrderId equals workOrder.Id
                where association.StoredFileId == storedFileId
                select workOrder.ProjectId)
            .ToListAsync(cancellationToken);

        var visitReportProjectIds = await (
                from visit in dbContext.SurveyVisits.AsNoTracking()
                join workOrder in dbContext.SurveyWorkOrders.AsNoTracking()
                    on visit.SurveyWorkOrderId equals workOrder.Id
                where visit.VisitReportFileId == storedFileId
                select workOrder.ProjectId)
            .ToListAsync(cancellationToken);

        var finalReportProjectIds = await dbContext.SurveyWorkOrders
            .AsNoTracking()
            .Where(workOrder => workOrder.FinalSurveyReportFileId == storedFileId)
            .Select(workOrder => workOrder.ProjectId)
            .ToListAsync(cancellationToken);

        return visitFileProjectIds
            .Concat(visitReportProjectIds)
            .Concat(finalReportProjectIds)
            .Distinct()
            .Select(projectId => new SurveyFileAssociation(projectId, file))
            .ToArray();
    }

    public void Add(SurveyWorkOrder workOrder) => dbContext.SurveyWorkOrders.Add(workOrder);

    public void Add(StoredFile file) => dbContext.StoredFiles.Add(file);

    public void Add(SurveyVisitFile file) => dbContext.SurveyVisitFiles.Add(file);

    public void Remove(SurveyVisitFile file) => dbContext.SurveyVisitFiles.Remove(file);

    public void Add(SurveyVisit visit) => dbContext.SurveyVisits.Add(visit);

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new SurveyConflictException(
                "The survey was changed by another request. Reload it and try again.");
        }
        catch (DbUpdateException exception) when (
            IsUniqueViolation(exception, "IX_SurveyWorkOrders_ProjectId"))
        {
            throw new SurveyConflictException(
                "This project already has a survey work order. A replacement can only be created after cancellation.");
        }
        catch (DbUpdateException exception) when (
            IsUniqueViolation(exception, "IX_SurveyVisits_SurveyWorkOrderId"))
        {
            throw new SurveyConflictException(
                "Another active visit already exists for this survey work order.");
        }
    }

    private IQueryable<Project> AccessibleProjects(
        Guid userId,
        bool canManageAllProjects)
    {
        var query = dbContext.Projects.AsNoTracking();
        return canManageAllProjects
            ? query
            : query.Where(project => dbContext.ProjectAssignments.Any(assignment =>
                assignment.ProjectId == project.Id &&
                assignment.DesignerUserId == userId &&
                assignment.EndedAt == null) ||
                dbContext.ProjectStageAssignments.Any(assignment =>
                    assignment.ProjectId == project.Id &&
                    assignment.UserId == userId &&
                    assignment.Stage == ProjectStage.Engineering &&
                    assignment.EndedAt == null));
    }

    private static IQueryable<SurveyWorkOrder> WithSurveyDetails(
        IQueryable<SurveyWorkOrder> query) =>
        query
            .Include(workOrder => workOrder.Visits)
            .ThenInclude(visit => visit.Files)
            .ThenInclude(file => file.StoredFile)
            .AsSplitQuery();

    private static bool IsUniqueViolation(
        DbUpdateException exception,
        string constraintName) =>
        exception.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation
        } postgresException &&
        postgresException.ConstraintName == constraintName;

    private async Task<IReadOnlyList<SurveyWorkspaceRecord>> MapWorkOrdersAsync(
        IReadOnlyList<SurveyWorkOrder> workOrders,
        CancellationToken cancellationToken)
    {
        if (workOrders.Count == 0)
        {
            return [];
        }

        var projectIds = workOrders.Select(workOrder => workOrder.ProjectId)
            .Distinct()
            .ToArray();
        var projects = await dbContext.Projects
            .AsNoTracking()
            .Where(project => projectIds.Contains(project.Id))
            .ToDictionaryAsync(project => project.Id, cancellationToken);

        var storedFileIds = workOrders
            .SelectMany(workOrder =>
                workOrder.Visits.SelectMany(visit =>
                    visit.Files.Select(file => file.StoredFileId)
                        .Concat(visit.VisitReportFileId is { } visitReportId
                            ? [visitReportId]
                            : Array.Empty<Guid>()))
                    .Concat(workOrder.FinalSurveyReportFileId is { } finalReportId
                        ? [finalReportId]
                        : Array.Empty<Guid>()))
            .Distinct()
            .ToArray();
        var files = storedFileIds.Length == 0
            ? new Dictionary<Guid, StoredFile>()
            : await dbContext.StoredFiles
                .AsNoTracking()
                .Where(file => storedFileIds.Contains(file.Id))
                .ToDictionaryAsync(file => file.Id, cancellationToken);

        var creatorUserIds = workOrders.Select(workOrder => workOrder.CreatedByUserId);
        var userIds = creatorUserIds
            .Concat(workOrders
                .SelectMany(workOrder => workOrder.Visits)
                .Where(visit => visit.ConfirmedByDesignerUserId.HasValue)
                .Select(visit => visit.ConfirmedByDesignerUserId!.Value))
            .Distinct()
            .ToArray();
        var userNames = userIds.Length == 0
            ? new Dictionary<Guid, string>()
            : await dbContext.ProjectUsers
                .AsNoTracking()
                .Where(user => userIds.Contains(user.Id))
                .ToDictionaryAsync(user => user.Id, user => user.Name, cancellationToken);

        StoredFileTimelineView? MapFile(Guid? fileId)
        {
            if (!fileId.HasValue)
            {
                return null;
            }

            if (!files.TryGetValue(fileId.Value, out var file))
            {
                throw new InvalidOperationException(
                    $"Survey file metadata '{fileId.Value}' is missing.");
            }

            return MapStoredFile(file);
        }

        return workOrders.Select(workOrder =>
        {
            if (!projects.TryGetValue(workOrder.ProjectId, out var project))
            {
                throw new InvalidOperationException(
                    $"Survey project '{workOrder.ProjectId}' is missing.");
            }

            var visitViews = workOrder.Visits
                .OrderBy(visit => visit.CreatedAt)
                .ThenBy(visit => visit.Id)
                .Select(visit => new SurveyVisitTimelineView(
                    visit.Id,
                    visit.Status.ToString(),
                    visit.PlannedDate,
                    visit.ActualVisitDate,
                    visit.CreatedAt,
                    visit.UpdatedAt,
                    visit.Findings,
                    visit.NoResultReason,
                    visit.Notes,
                    visit.ConfirmedAt,
                    visit.ConfirmedByDesignerUserId is { } confirmerId &&
                    userNames.TryGetValue(confirmerId, out var confirmerName)
                        ? confirmerName
                        : null,
                    visit.Personnel
                        .Select(person => new SurveyPersonnelTimelineView(
                            person.Name,
                            person.Phone))
                        .ToArray(),
                    visit.Files
                        .Select(file => new SurveyVisitFileTimelineView(
                            file.Category.ToString(),
                            MapFile(file.StoredFileId)!))
                        .ToArray(),
                    MapFile(visit.VisitReportFileId),
                    visit.SurveyType.ToString()))
                .ToArray();

            var timelineWorkOrder = new SurveyWorkOrderTimelineView(
                workOrder.Id,
                workOrder.SurveyNumber,
                visitViews.LastOrDefault()?.SurveyType ?? workOrder.SurveyType.ToString(),
                workOrder.Status.ToString(),
                workOrder.PlannedSurveyDate,
                workOrder.CreatedAt,
                workOrder.UpdatedAt,
                userNames.TryGetValue(workOrder.CreatedByUserId, out var creatorName)
                    ? creatorName
                    : null,
                workOrder.Notes,
                MapFile(workOrder.FinalSurveyReportFileId),
                visitViews);

            return new SurveyWorkspaceRecord(
                project.Id,
                project.ProjectNumber,
                project.BrandNameSnapshot,
                project.MallNameSnapshot,
                timelineWorkOrder);
        }).ToArray();
    }

    private static StoredFileTimelineView MapStoredFile(StoredFile file) =>
        new(file.Id, file.OriginalFileName, file.ContentType, file.FileSize, file.UploadedAt!.Value);
}
