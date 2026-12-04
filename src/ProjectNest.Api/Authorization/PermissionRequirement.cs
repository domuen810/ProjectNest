using Microsoft.AspNetCore.Authorization;

namespace ProjectNest.Api.Authorization;

public sealed record PermissionRequirement(string Permission) : IAuthorizationRequirement;
