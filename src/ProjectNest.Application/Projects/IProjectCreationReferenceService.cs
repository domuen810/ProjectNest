namespace ProjectNest.Application.Projects;

public sealed record ProjectDesignerOption(Guid Id, string Name);

public sealed record ProjectContactOption(
    Guid Id, string Name, string? Position, string? Phone, string? Email);

public interface IProjectCreationReferenceService
{
    Task<IReadOnlyList<ProjectDesignerOption>> GetDesignersAsync(CancellationToken cancellationToken);

    Task<bool> IsEligibleDesignerAsync(Guid userId, CancellationToken cancellationToken);

    Task<bool> IsActiveMallAsync(Guid mallId, CancellationToken cancellationToken);

    Task<IReadOnlyList<ProjectContactOption>> GetContactsAsync(
        Guid? brandId, Guid? mallId, CancellationToken cancellationToken);
}
