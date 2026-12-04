using System.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Identity;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Identity;

public sealed class IdentityManagementService(
    ProjectNestDbContext dbContext,
    UserManager<ApplicationUser> userManager) : IIdentityManagementService, IAdminBootstrapService
{
    public async Task<IReadOnlyList<IdentityUserView>> GetUsersAsync(
        CancellationToken cancellationToken)
    {
        var users = await dbContext.ProjectUsers
            .AsNoTracking()
            .Include(user => user.SystemRoles)
            .OrderBy(user => user.Name)
            .ToListAsync(cancellationToken);

        var positions = await dbContext.JobPositions
            .AsNoTracking()
            .ToDictionaryAsync(position => position.Id, cancellationToken);
        var loginAccountIds = await dbContext.Users
            .AsNoTracking()
            .Select(user => user.Id)
            .ToHashSetAsync(cancellationToken);

        return users.Select(user => MapUser(user, positions[user.JobPositionId], loginAccountIds))
            .ToArray();
    }

    public async Task<IdentityUserView?> GetUserAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var user = await dbContext.ProjectUsers
            .AsNoTracking()
            .Include(candidate => candidate.SystemRoles)
            .SingleOrDefaultAsync(candidate => candidate.Id == userId, cancellationToken);
        if (user is null)
        {
            return null;
        }

        var position = await dbContext.JobPositions
            .AsNoTracking()
            .SingleAsync(candidate => candidate.Id == user.JobPositionId, cancellationToken);
        var hasLoginAccount = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(candidate => candidate.Id == userId, cancellationToken);
        return MapUser(
            user,
            position,
            hasLoginAccount ? new HashSet<Guid> { userId } : new HashSet<Guid>());
    }

    public Task<IReadOnlyList<SystemRoleView>> GetRolesAsync(CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<SystemRoleView>>(SystemRoleCatalog.All
            .Select(role => new SystemRoleView(role.Code, role.Name))
            .ToArray());

    public Task<IReadOnlyList<JobPositionView>> GetJobPositionsAsync(
        CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<JobPositionView>>(JobPositionCatalog.All
            .Select(position => new JobPositionView(position.Code, position.Name))
            .ToArray());

    public async Task<IdentityUserView> CreateUserAsync(
        CreateIdentityUserCommand command,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            cancellationToken);
        var result = await CreateUserCoreAsync(command, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    public async Task<IdentityUserView?> UpdateUserAsync(
        Guid userId,
        UpdateIdentityUserCommand command,
        CancellationToken cancellationToken)
    {
        var user = await dbContext.ProjectUsers
            .Include(candidate => candidate.SystemRoles)
            .SingleOrDefaultAsync(candidate => candidate.Id == userId, cancellationToken);
        var identityUser = await userManager.FindByIdAsync(userId.ToString());
        if (user is null || identityUser is null)
        {
            return null;
        }

        var positionDefinition = JobPositionCatalog.FindByCode(command.JobPositionCode);
        if (positionDefinition is null)
        {
            throw ValidationError(nameof(command.JobPositionCode), "Select a valid job position.");
        }

        var cleanName = command.Name.Trim();
        var cleanEmail = command.Email.Trim();
        if (string.IsNullOrWhiteSpace(cleanName))
        {
            throw ValidationError(nameof(command.Name), "Name is required.");
        }

        if (string.IsNullOrWhiteSpace(cleanEmail))
        {
            throw ValidationError(nameof(command.Email), "Email is required.");
        }

        var emailExists = await dbContext.ProjectUsers
            .AnyAsync(
                candidate => candidate.Id != userId &&
                    candidate.Email.ToUpper() == cleanEmail.ToUpper(),
                cancellationToken);
        if (emailExists)
        {
            throw ValidationError(nameof(command.Email), "An account with this email already exists.");
        }

        var roleDefinitions = ResolveRoles(command.SystemRoleCodes);
        var roles = await dbContext.SystemRoles
            .Where(role => roleDefinitions.Select(definition => definition.Code).Contains(role.Code))
            .ToDictionaryAsync(role => role.Code, cancellationToken);
        if (roles.Count != roleDefinitions.Count)
        {
            throw new InvalidOperationException(
                "The fixed SystemRole catalog has not been seeded. Apply the approved Identity migration before managing users.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            cancellationToken);
        var emailResult = await userManager.SetEmailAsync(identityUser, cleanEmail);
        EnsureSucceeded(emailResult);
        var userNameResult = await userManager.SetUserNameAsync(identityUser, cleanEmail);
        EnsureSucceeded(userNameResult);

        var assignedRoleCodes = await userManager.GetRolesAsync(identityUser);
        var removeResult = await userManager.RemoveFromRolesAsync(identityUser, assignedRoleCodes);
        EnsureSucceeded(removeResult);

        var addResult = await userManager.AddToRolesAsync(
            identityUser,
            roleDefinitions.Select(definition => definition.Code));
        EnsureSucceeded(addResult);

        foreach (var existingRole in user.SystemRoles.ToArray())
        {
            user.RemoveSystemRole(existingRole);
        }

        foreach (var definition in roleDefinitions)
        {
            user.AssignSystemRole(roles[definition.Code]);
        }

        user.ChangeName(cleanName);
        user.ChangeEmail(cleanEmail);
        var position = await dbContext.JobPositions
            .SingleAsync(candidate => candidate.Code == positionDefinition.Code, cancellationToken);
        user.ChangeJobPosition(position);

        if (command.IsActive)
        {
            user.Reactivate();
        }
        else
        {
            user.Deactivate();
        }

        var stampResult = await userManager.UpdateSecurityStampAsync(identityUser);
        EnsureSucceeded(stampResult);
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return MapUser(user, position, new HashSet<Guid> { user.Id });
    }

    public async Task<IdentityUserView> InitializeAdministratorAsync(
        string name,
        string email,
        string password,
        string jobPositionCode,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            IsolationLevel.Serializable,
            cancellationToken);

        var administratorExists = await dbContext.ProjectUsers
            .AnyAsync(
                user => user.SystemRoles.Any(role => role.Code == SystemRoleCatalog.AdminCode),
                cancellationToken);
        if (administratorExists)
        {
            throw new IdentityConflictException(
                "An administrator already exists. Bootstrap initialization is only allowed once.");
        }

        var result = await CreateUserCoreAsync(new CreateIdentityUserCommand(
            name,
            email,
            password,
            jobPositionCode,
            [SystemRoleCatalog.AdminCode]), cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return result;
    }

    private async Task<IdentityUserView> CreateUserCoreAsync(
        CreateIdentityUserCommand command,
        CancellationToken cancellationToken)
    {
        var positionDefinition = JobPositionCatalog.FindByCode(command.JobPositionCode);
        if (positionDefinition is null)
        {
            throw ValidationError(nameof(command.JobPositionCode), "Select a valid job position.");
        }

        var roleDefinitions = ResolveRoles(command.SystemRoleCodes);
        var roles = await dbContext.SystemRoles
            .Where(role => roleDefinitions.Select(definition => definition.Code).Contains(role.Code))
            .ToDictionaryAsync(role => role.Code, cancellationToken);
        var position = await dbContext.JobPositions
            .SingleOrDefaultAsync(
                candidate => candidate.Code == positionDefinition.Code,
                cancellationToken);
        if (position is null || roles.Count != roleDefinitions.Count)
        {
            throw new InvalidOperationException(
                "The fixed Identity catalog has not been seeded. Create the approved database migration and apply it before using Identity.");
        }

        var cleanName = command.Name.Trim();
        var cleanEmail = command.Email.Trim();
        if (string.IsNullOrWhiteSpace(cleanName) || string.IsNullOrWhiteSpace(cleanEmail))
        {
            throw ValidationError("name", "Name and email are required.");
        }

        var emailExists = await dbContext.ProjectUsers
            .AnyAsync(
                user => user.Email.ToUpper() == cleanEmail.ToUpper(),
                cancellationToken);
        if (emailExists)
        {
            throw ValidationError("email", "An account with this email already exists.");
        }

        var domainUser = new User(cleanName, cleanEmail, position);
        foreach (var definition in roleDefinitions)
        {
            domainUser.AssignSystemRole(roles[definition.Code]);
        }

        dbContext.ProjectUsers.Add(domainUser);
        await dbContext.SaveChangesAsync(cancellationToken);

        var identityUser = new ApplicationUser
        {
            Id = domainUser.Id,
            UserName = cleanEmail,
            Email = cleanEmail,
            EmailConfirmed = false
        };
        var createResult = await userManager.CreateAsync(identityUser, command.Password);
        EnsureSucceeded(createResult);

        var roleResult = await userManager.AddToRolesAsync(
            identityUser,
            roleDefinitions.Select(definition => definition.Code));
        EnsureSucceeded(roleResult);

        return MapUser(domainUser, position, new HashSet<Guid> { domainUser.Id });
    }

    private static IReadOnlyList<SystemRoleDefinition> ResolveRoles(
        IReadOnlyList<string> systemRoleCodes)
    {
        var definitions = new List<SystemRoleDefinition>(systemRoleCodes.Count);
        foreach (var roleCode in systemRoleCodes.Distinct(StringComparer.Ordinal))
        {
            var definition = SystemRoleCatalog.FindByCode(roleCode);
            if (definition is null)
            {
                throw ValidationError(
                    nameof(systemRoleCodes),
                    $"'{roleCode}' is not a valid SystemRole.");
            }

            definitions.Add(definition);
        }

        return definitions;
    }

    private static IdentityUserView MapUser(
        User user,
        JobPosition position,
        IReadOnlySet<Guid> loginAccountIds) =>
        new(
            user.Id,
            user.Name,
            user.Email,
            position.Code,
            position.Name,
            user.IsActive,
            loginAccountIds.Contains(user.Id),
            user.SystemRoles.Select(role => role.Code).Order().ToArray(),
            user.SystemRoles
                .SelectMany(role => SystemRoleCatalog.FindByCode(role.Code)?.Permissions ?? [])
                .Distinct(StringComparer.Ordinal)
                .Order(StringComparer.Ordinal)
                .ToArray());

    private static IdentityValidationException ValidationError(string key, string message) =>
        new(new Dictionary<string, string[]>
        {
            [key] = [message]
        });

    private static void EnsureSucceeded(IdentityResult result)
    {
        if (result.Succeeded)
        {
            return;
        }

        var errors = result.Errors
            .GroupBy(error => string.IsNullOrWhiteSpace(error.Code) ? "identity" : error.Code)
            .ToDictionary(
                group => group.Key,
                group => group.Select(error => error.Description).ToArray());
        throw new IdentityValidationException(errors);
    }
}
