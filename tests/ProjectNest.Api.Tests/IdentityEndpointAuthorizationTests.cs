using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using ProjectNest.Api.Endpoints;
using ProjectNest.Application.Identity;

namespace ProjectNest.Api.Tests;

public sealed class IdentityEndpointAuthorizationTests
{
    [Theory]
    [InlineData("ADMIN", true)]
    [InlineData("MANAGER", false)]
    [InlineData("STAFF", false)]
    public async Task UserManagementEndpoints_RequireAdministrator(string role, bool allowed)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Services.AddAuthorization();
        builder.Services.AddSingleton<IIdentityAuthenticationService>(
            _ => throw new InvalidOperationException("Not needed for policy tests."));
        builder.Services.AddSingleton<IIdentityManagementService>(
            _ => throw new InvalidOperationException("Not needed for policy tests."));
        await using var app = builder.Build();
        app.MapIdentityEndpoints();
        var endpoints = ((IEndpointRouteBuilder)app).DataSources
            .SelectMany(source => source.Endpoints)
            .ToArray();
        var provider = app.Services.GetRequiredService<IAuthorizationPolicyProvider>();
        var authorization = app.Services.GetRequiredService<IAuthorizationService>();
        var user = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.Role, role)], "test"));

        foreach (var endpointName in new[]
        {
            "GetIdentityUsers", "GetIdentityUserById", "UpdateIdentityUserProfile",
            "UpdateIdentityUserAccess", "DeactivateIdentityUser", "GetMilestonePermissionCatalog"
        })
        {
            var endpoint = Assert.Single(endpoints, item =>
                item.Metadata.GetMetadata<IEndpointNameMetadata>()?.EndpointName == endpointName);
            var policy = await AuthorizationPolicy.CombineAsync(
                provider,
                endpoint.Metadata.GetOrderedMetadata<IAuthorizeData>(),
                endpoint.Metadata.GetOrderedMetadata<AuthorizationPolicy>());
            Assert.NotNull(policy);
            var result = await authorization.AuthorizeAsync(user, null, policy);
            Assert.Equal(allowed, result.Succeeded);
        }
    }
}
