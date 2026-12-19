using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Http.HttpResults;
using ProjectNest.Application.Identity;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Api.Endpoints;

public static class IdentityEndpoints
{
    public static void MapIdentityEndpoints(this WebApplication app)
    {
        var identity = app.MapGroup("/api/identity");

        identity.MapPost("/login", async Task<Results<Ok<IdentityUserResponse>, UnauthorizedHttpResult>> (
            LoginRequest request,
            IIdentityAuthenticationService authenticationService,
            CancellationToken cancellationToken) =>
        {
            var user = await authenticationService.SignInAsync(
                request.Email,
                request.Password,
                cancellationToken);
            return user is null
                ? TypedResults.Unauthorized()
                : TypedResults.Ok(ToResponse(user));
        })
            .AllowAnonymous()
            .WithName("IdentityLogin")
            .WithSummary("Sign in")
            .WithDescription("Authenticates a user and issues a secure session cookie.")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status401Unauthorized);

        identity.MapPost("/logout", async Task<NoContent> (
            IIdentityAuthenticationService authenticationService,
            CancellationToken cancellationToken) =>
        {
            await authenticationService.SignOutAsync();
            return TypedResults.NoContent();
        })
            .RequireAuthorization()
            .WithName("IdentityLogout")
            .WithSummary("Sign out")
            .WithDescription("Ends the current authenticated session.")
            .Produces(StatusCodes.Status204NoContent);

        identity.MapGet("/me", async Task<Results<Ok<IdentityUserResponse>, UnauthorizedHttpResult>> (
            ClaimsPrincipal principal,
            IIdentityAuthenticationService authenticationService,
            CancellationToken cancellationToken) =>
        {
            var userIdValue = principal.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!Guid.TryParse(userIdValue, out var userId))
            {
                return TypedResults.Unauthorized();
            }

            var user = await authenticationService.GetUserAsync(userId, cancellationToken);
            return user is null || !user.IsActive
                ? TypedResults.Unauthorized()
                : TypedResults.Ok(ToResponse(user));
        })
            .RequireAuthorization()
            .WithName("GetIdentityMe")
            .WithSummary("Get the current user")
            .WithDescription("Returns the authenticated user's profile and access assignments.")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status401Unauthorized);

        var admin = identity.MapGroup("")
            .RequireAuthorization(policy => policy.RequireRole(SystemRoleCatalog.AdminCode));

        admin.MapGet("/users", async (
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
                (await managementService.GetUsersAsync(cancellationToken))
                .Select(ToResponse)
                .ToArray())
            .WithName("GetIdentityUsers")
            .WithSummary("List users")
            .WithDescription("Returns users with their fixed job position and assigned system roles.")
            .Produces<IdentityUserResponse[]>(StatusCodes.Status200OK);

        admin.MapGet("/users/{id:guid}", async Task<Results<Ok<IdentityUserResponse>, NotFound>> (
            Guid id,
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
        {
            var user = await managementService.GetUserAsync(id, cancellationToken);
            return user is null
                ? TypedResults.NotFound()
                : TypedResults.Ok(ToResponse(user));
        })
            .WithName("GetIdentityUserById")
            .WithSummary("Get a user")
            .WithDescription("Returns one user by ID.")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound);

        admin.MapPost("/users", async Task<Created<IdentityUserResponse>> (
            CreateIdentityUserRequest request,
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
        {
            var user = await managementService.CreateUserAsync(
                new CreateIdentityUserCommand(
                    request.Name,
                    request.Email,
                    request.Password,
                    request.JobPositionCode,
                    request.SystemRoleCodes, request.MilestonePermissionCodes),
                cancellationToken);

            var response = ToResponse(user);
            return TypedResults.Created($"/api/identity/users/{user.Id}", response);
        })
            .WithName("CreateIdentityUser")
            .WithSummary("Create a user")
            .WithDescription("Creates a user, login account, job-position assignment, and selected system-role assignments.")
            .Produces<IdentityUserResponse>(StatusCodes.Status201Created)
            .ProducesValidationProblem();

        admin.MapPut("/users/{id:guid}", async Task<Results<Ok<IdentityUserResponse>, NotFound>> (
            Guid id,
            UpdateIdentityUserRequest request,
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
        {
            var user = await managementService.UpdateUserAsync(
                id,
                new UpdateIdentityUserCommand(
                    request.Name,
                    request.Email,
                    request.JobPositionCode,
                    request.IsActive,
                    request.SystemRoleCodes),
                cancellationToken);
            return user is null
                ? TypedResults.NotFound()
                : TypedResults.Ok(ToResponse(user));
        })
            .WithName("UpdateIdentityUser")
            .WithSummary("Update a user")
            .WithDescription("Updates the user's name, email, job position, active state, and system-role assignments.")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound)
            .ProducesValidationProblem();

        admin.MapPut("/users/{id:guid}/profile",
            async Task<Results<Ok<IdentityUserResponse>, NotFound>> (
                Guid id,
                UpdateIdentityUserProfileRequest request,
                IIdentityManagementService managementService,
                CancellationToken cancellationToken) =>
            {
                var user = await managementService.UpdateUserProfileAsync(
                    id,
                    new UpdateIdentityUserProfileCommand(
                        request.Name,
                        request.Email,
                        request.JobPositionCode),
                    cancellationToken);
                return user is null
                    ? TypedResults.NotFound()
                    : TypedResults.Ok(ToResponse(user));
            })
            .WithName("UpdateIdentityUserProfile")
            .WithSummary("Update a user's profile and job position")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound)
            .ProducesValidationProblem();

        admin.MapPut("/users/{id:guid}/access",
            async Task<Results<Ok<IdentityUserResponse>, NotFound>> (
                Guid id,
                UpdateIdentityUserAccessRequest request,
                IIdentityManagementService managementService,
                CancellationToken cancellationToken) =>
            {
                var user = await managementService.UpdateUserAccessAsync(
                    id,
                    new UpdateIdentityUserAccessCommand(
                        request.SystemRoleCodes,
                        request.MilestonePermissionCodes),
                    cancellationToken);
                return user is null
                    ? TypedResults.NotFound()
                    : TypedResults.Ok(ToResponse(user));
            })
            .WithName("UpdateIdentityUserAccess")
            .WithSummary("Update a user's system roles and milestone permissions")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound)
            .ProducesValidationProblem();

        admin.MapPost("/users/{id:guid}/deactivate",
            async Task<Results<Ok<IdentityUserResponse>, NotFound>> (
                Guid id,
                IIdentityManagementService managementService,
                CancellationToken cancellationToken) =>
            {
                var user = await managementService.DeactivateUserAsync(
                    id,
                    cancellationToken);
                return user is null
                    ? TypedResults.NotFound()
                    : TypedResults.Ok(ToResponse(user));
            })
            .WithName("DeactivateIdentityUser")
            .WithSummary("Deactivate a user without deleting history")
            .Produces<IdentityUserResponse>(StatusCodes.Status200OK)
            .Produces(StatusCodes.Status404NotFound);

        admin.MapPost("/users/{id:guid}/reactivate", async Task<IResult> (
            Guid id, IIdentityManagementService service, CancellationToken ct) =>
            await service.ReactivateUserAsync(id, ct) is { } user
                ? Results.Ok(ToResponse(user)) : Results.NotFound())
            .WithName("ReactivateIdentityUser");

        admin.MapGet("/roles", async (
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
                (await managementService.GetRolesAsync(cancellationToken))
                .Select(role => new SystemRoleResponse(role.Code, role.Name))
                .ToArray())
            .WithName("GetSystemRoleCatalog")
            .WithSummary("List system roles")
            .WithDescription("Returns the fixed SystemRole catalog; roles cannot be created through the API.")
            .Produces<SystemRoleResponse[]>(StatusCodes.Status200OK);

        admin.MapGet("/job-positions", async (
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
                (await managementService.GetJobPositionsAsync(cancellationToken))
                .Select(position => new JobPositionResponse(position.Code, position.Name))
                .ToArray())
            .WithName("GetJobPositionCatalog")
            .WithSummary("List job positions")
            .WithDescription("Returns the fixed JobPosition catalog.")
            .Produces<JobPositionResponse[]>(StatusCodes.Status200OK);

        admin.MapGet("/milestone-permissions", async (
            IIdentityManagementService managementService,
            CancellationToken cancellationToken) =>
                (await managementService.GetMilestonePermissionsAsync(cancellationToken))
                    .Select(permission => new MilestonePermissionResponse(
                        permission.Code,
                        permission.Name))
                    .ToArray())
            .WithName("GetMilestonePermissionCatalog")
            .WithSummary("List independently assignable milestone permissions")
            .Produces<MilestonePermissionResponse[]>(StatusCodes.Status200OK);
    }

    private static IdentityUserResponse ToResponse(IdentityUserView user) =>
        new(
            user.Id,
            user.Name,
            user.Email,
            user.JobPositionCode,
            user.JobPositionName,
            user.IsActive,
            user.HasLoginAccount,
            user.LastActiveAt,
            user.SystemRoleCodes,
            user.MilestonePermissionCodes,
            user.Permissions);
}

/// <summary>Credentials submitted to start a user session.</summary>
public sealed record LoginRequest
{
    /// <summary>The account email address.</summary>
    [Required, EmailAddress]
    public required string Email { get; init; }

    /// <summary>The account password.</summary>
    [Required]
    public required string Password { get; init; }
}

/// <summary>Data returned for a user and their access assignments.</summary>
public sealed record IdentityUserResponse(
    Guid Id,
    string Name,
    string Email,
    string JobPositionCode,
    string JobPositionName,
    bool IsActive,
    bool HasLoginAccount,
    DateTime? LastActiveAt,
    IReadOnlyList<string> SystemRoleCodes,
    IReadOnlyList<string> MilestonePermissionCodes,
    IReadOnlyList<string> Permissions);

/// <summary>Profile fields and job position to update without changing access.</summary>
public sealed record UpdateIdentityUserProfileRequest
{
    [Required, StringLength(200, MinimumLength = 1)]
    public required string Name { get; init; }

    [Required, EmailAddress, StringLength(320)]
    public required string Email { get; init; }

    [Required]
    public required string JobPositionCode { get; init; }
}

/// <summary>The complete system-role and milestone-permission assignments.</summary>
public sealed record UpdateIdentityUserAccessRequest
{
    [Required]
    public required IReadOnlyList<string> SystemRoleCodes { get; init; }

    [Required]
    public required IReadOnlyList<string> MilestonePermissionCodes { get; init; }
}

/// <summary>A fixed system role available for assignment.</summary>
public sealed record SystemRoleResponse(string Code, string Name);

/// <summary>A fixed job position available for assignment.</summary>
public sealed record JobPositionResponse(string Code, string Name);

/// <summary>A milestone permission available for individual assignment.</summary>
public sealed record MilestonePermissionResponse(string Code, string Name);

/// <summary>Data required to create a user login and access assignments.</summary>
public sealed record CreateIdentityUserRequest
{
    /// <summary>The user's display name.</summary>
    [Required, StringLength(200, MinimumLength = 1)]
    public required string Name { get; init; }

    /// <summary>The user's unique email address.</summary>
    [Required, EmailAddress, StringLength(320)]
    public required string Email { get; init; }

    /// <summary>The initial password, validated against the configured Identity password policy.</summary>
    [Required]
    public required string Password { get; init; }

    /// <summary>The selected code from the fixed JobPosition catalog.</summary>
    [Required]
    public required string JobPositionCode { get; init; }

    /// <summary>Codes from the fixed SystemRole catalog to assign to the user.</summary>
    public required IReadOnlyList<string> SystemRoleCodes { get; init; }
    public IReadOnlyList<string>? MilestonePermissionCodes { get; init; }
}

/// <summary>Data required to update a user's access assignments and active state.</summary>
public sealed record UpdateIdentityUserRequest
{
    /// <summary>The user's display name.</summary>
    [Required, StringLength(200, MinimumLength = 1)]
    public required string Name { get; init; }

    /// <summary>The user's unique email address and sign-in name.</summary>
    [Required, EmailAddress, StringLength(320)]
    public required string Email { get; init; }

    /// <summary>The selected code from the fixed JobPosition catalog.</summary>
    [Required]
    public required string JobPositionCode { get; init; }

    /// <summary>Whether the user may sign in and use the system.</summary>
    public required bool IsActive { get; init; }

    /// <summary>The complete set of SystemRole codes assigned to the user.</summary>
    public required IReadOnlyList<string> SystemRoleCodes { get; init; }
}
