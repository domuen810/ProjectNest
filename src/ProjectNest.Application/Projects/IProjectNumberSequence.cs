namespace ProjectNest.Application.Projects;

public interface IProjectNumberSequence
{
    Task<long> NextAsync(Guid brandId, Guid mallId, int year, CancellationToken cancellationToken);
}
