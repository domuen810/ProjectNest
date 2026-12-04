using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Identity;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Identity;

public sealed class IdentityAuthenticationService(
    ProjectNestDbContext dbContext,
    UserManager<ApplicationUser> userManager,
    SignInManager<ApplicationUser> signInManager) : IIdentityAuthenticationService
{
    public async Task<IdentityUserView?> SignInAsync(
        string email,
        string password,
        CancellationToken cancellationToken)
    {
        var identityUser = await userManager.FindByEmailAsync(email.Trim());
        if (identityUser is null)
        {
            return null;
        }

        var domainUser = await dbContext.ProjectUsers
            .AsNoTracking()
            .Include(user => user.SystemRoles)
            .SingleOrDefaultAsync(user => user.Id == identityUser.Id, cancellationToken);
        if (domainUser is null || !domainUser.IsActive)
        {
            return null;
        }

        var signInResult = await signInManager.CheckPasswordSignInAsync(
            identityUser,
            password,
            lockoutOnFailure: true);
        if (!signInResult.Succeeded)
        {
            return null;
        }

        var position = await dbContext.JobPositions
            .AsNoTracking()
            .SingleAsync(candidate => candidate.Id == domainUser.JobPositionId, cancellationToken);
        await signInManager.SignInAsync(identityUser, isPersistent: false);

        return new IdentityUserView(
            domainUser.Id,
            domainUser.Name,
            domainUser.Email,
            position.Code,
            position.Name,
            domainUser.IsActive,
            true,
            domainUser.SystemRoles.Select(role => role.Code).Order().ToArray(),
            GetPermissions(domainUser.SystemRoles));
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
        var loginAccountExists = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(candidate => candidate.Id == userId, cancellationToken);
        return new IdentityUserView(
            user.Id,
            user.Name,
            user.Email,
            position.Code,
            position.Name,
            user.IsActive,
            loginAccountExists,
            user.SystemRoles.Select(role => role.Code).Order().ToArray(),
            GetPermissions(user.SystemRoles));
    }

    public Task SignOutAsync() => signInManager.SignOutAsync();

    private static IReadOnlyList<string> GetPermissions(IReadOnlyList<SystemRole> roles) =>
        roles.SelectMany(role => SystemRoleCatalog.FindByCode(role.Code)?.Permissions ?? [])
            .Distinct(StringComparer.Ordinal)
            .Order(StringComparer.Ordinal)
            .ToArray();
}
