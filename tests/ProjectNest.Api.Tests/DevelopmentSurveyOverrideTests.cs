using System.Security.Claims;
using ProjectNest.Api.Authorization;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Tests;

public sealed class DevelopmentSurveyOverrideTests
{
    [Theory]
    [InlineData(true, true, SystemRoleCatalog.AdminCode, true)]
    [InlineData(true, false, SystemRoleCatalog.AdminCode, false)]
    [InlineData(false, true, SystemRoleCatalog.AdminCode, false)]
    [InlineData(true, true, SystemRoleCatalog.ManagerCode, false)]
    [InlineData(true, true, SystemRoleCatalog.StaffCode, false)]
    public void Override_requires_development_explicit_opt_in_and_admin(
        bool isDevelopment, bool enabled, string role, bool expected)
    {
        var principal = new ClaimsPrincipal(
            new ClaimsIdentity([new Claim(ClaimTypes.Role, role)], "test"));

        Assert.Equal(expected, DevelopmentSurveyOverride.IsAllowed(isDevelopment, enabled, principal));
    }
}
