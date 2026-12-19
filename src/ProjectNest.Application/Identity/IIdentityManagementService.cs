namespace ProjectNest.Application.Identity;

public interface IIdentityManagementService
{
    Task<IReadOnlyList<IdentityUserView>> GetUsersAsync(CancellationToken cancellationToken);

    Task<IdentityUserView?> GetUserAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<SystemRoleView>> GetRolesAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<JobPositionView>> GetJobPositionsAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<MilestonePermissionView>> GetMilestonePermissionsAsync(
        CancellationToken cancellationToken);

    Task<IdentityUserView> CreateUserAsync(
        CreateIdentityUserCommand command,
        CancellationToken cancellationToken);

    Task<IdentityUserView?> UpdateUserAsync(
        Guid userId,
        UpdateIdentityUserCommand command,
        CancellationToken cancellationToken);

    Task<IdentityUserView?> UpdateUserProfileAsync(
        Guid userId,
        UpdateIdentityUserProfileCommand command,
        CancellationToken cancellationToken);

    Task<IdentityUserView?> UpdateUserAccessAsync(
        Guid userId,
        UpdateIdentityUserAccessCommand command,
        CancellationToken cancellationToken);

    Task<IdentityUserView?> ReactivateUserAsync(Guid userId, CancellationToken cancellationToken);

    Task<IdentityUserView?> DeactivateUserAsync(
        Guid userId,
        CancellationToken cancellationToken);
}
