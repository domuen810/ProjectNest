using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using ProjectNest.Api.Authorization;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Tests;

public sealed class PermissionAuthorizationHandlerTests
{
    [Theory]
    [InlineData("ADMIN", "identity.users.manage", true)]
    [InlineData("ADMIN", "projects.manage", true)]
    [InlineData("MANAGER", "projects.manage", true)]
    [InlineData("MANAGER", "identity.users.manage", false)]
    [InlineData("MANAGER", "identity.roles.manage", false)]
    [InlineData("STAFF", "projects.view", true)]
    [InlineData("STAFF", "surveys.manage-assigned", true)]
    [InlineData("STAFF", "projects.manage", false)]
    [InlineData("STAFF", "identity.users.manage", false)]
    [InlineData("STAFF", "directory.manage", false)]
    [InlineData("UNKNOWN", "projects.view", false)]
    public async Task HandleAsync_GrantsOnlyCataloguedRolePermissions(
        string roleCode,
        string permission,
        bool expected)
    {
        var requirement = new PermissionRequirement(permission);
        var identity = new ClaimsIdentity(
            [new Claim(ClaimTypes.Role, roleCode)],
            authenticationType: "test");
        var context = new AuthorizationHandlerContext(
            [requirement],
            new ClaimsPrincipal(identity),
            resource: null);
        var handler = new PermissionAuthorizationHandler();

        await handler.HandleAsync(context);

        Assert.Equal(expected, context.HasSucceeded);
    }
}
