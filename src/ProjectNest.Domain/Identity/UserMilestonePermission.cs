namespace ProjectNest.Domain.Identity;

public sealed class UserMilestonePermission
{
    public Guid UserId { get; private set; }
    public string PermissionCode { get; private set; }

    private UserMilestonePermission()
    {
        PermissionCode = string.Empty;
    }

    internal UserMilestonePermission(Guid userId, string permissionCode)
    {
        if (userId == Guid.Empty)
        {
            throw new ArgumentException("User is required.", nameof(userId));
        }

        if (MilestonePermissionCatalog.FindByCode(permissionCode) is null)
        {
            throw new ArgumentException(
                "Select a valid milestone permission.",
                nameof(permissionCode));
        }

        UserId = userId;
        PermissionCode = permissionCode;
    }
}
