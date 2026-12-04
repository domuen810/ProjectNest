namespace ProjectNest.Application.Identity;

public interface IAdminBootstrapService
{
    Task<IdentityUserView> InitializeAdministratorAsync(
        string name,
        string email,
        string password,
        string jobPositionCode,
        CancellationToken cancellationToken);
}
