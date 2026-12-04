namespace ProjectNest.Application.Identity;

public interface IIdentityAuthenticationService
{
    Task<IdentityUserView?> SignInAsync(
        string email,
        string password,
        CancellationToken cancellationToken);

    Task<IdentityUserView?> GetUserAsync(
        Guid userId,
        CancellationToken cancellationToken);

    Task SignOutAsync();
}
