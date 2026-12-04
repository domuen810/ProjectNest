namespace ProjectNest.Application.Identity;

public sealed record SystemRoleView(string Code, string Name);

public sealed record JobPositionView(string Code, string Name);

public sealed record IdentityUserView(
    Guid Id,
    string Name,
    string Email,
    string JobPositionCode,
    string JobPositionName,
    bool IsActive,
    bool HasLoginAccount,
    IReadOnlyList<string> SystemRoleCodes,
    IReadOnlyList<string> Permissions);

public sealed record CreateIdentityUserCommand(
    string Name,
    string Email,
    string Password,
    string JobPositionCode,
    IReadOnlyList<string> SystemRoleCodes);

public sealed record UpdateIdentityUserCommand(
    string Name,
    string Email,
    string JobPositionCode,
    bool IsActive,
    IReadOnlyList<string> SystemRoleCodes);
