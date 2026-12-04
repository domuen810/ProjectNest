using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Authorization;

public sealed class PermissionAuthorizationHandler
    : AuthorizationHandler<PermissionRequirement>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        PermissionRequirement requirement)
    {
        var roleCodes = context.User.FindAll(ClaimTypes.Role)
            .Select(claim => claim.Value)
            .ToHashSet(StringComparer.Ordinal);

        var hasPermission = SystemRoleCatalog.All.Any(role =>
            roleCodes.Contains(role.Code) &&
            role.Permissions.Contains(requirement.Permission, StringComparer.Ordinal));

        if (hasPermission)
        {
            context.Succeed(requirement);
        }

        return Task.CompletedTask;
    }
}
