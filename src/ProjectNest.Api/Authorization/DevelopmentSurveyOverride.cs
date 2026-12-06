using System.Security.Claims;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Authorization;

public static class DevelopmentSurveyOverride
{
    public static bool IsAllowed(bool isDevelopment, bool enabled, ClaimsPrincipal principal) =>
        isDevelopment && enabled && principal.IsInRole(SystemRoleCatalog.AdminCode);
}
