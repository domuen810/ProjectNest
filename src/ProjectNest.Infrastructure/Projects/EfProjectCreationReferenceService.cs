using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Projects;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Projects;

public sealed class EfProjectCreationReferenceService(ProjectNestDbContext dbContext)
    : IProjectCreationReferenceService
{
    private static readonly string DesignerPositionCode = JobPositionCatalog.All
        .Single(position => position.Code == "DESIGNER").Code;

    private IQueryable<User> EligibleDesigners() =>
        from user in dbContext.ProjectUsers.AsNoTracking()
        join position in dbContext.JobPositions.AsNoTracking()
            on user.JobPositionId equals position.Id
        where user.IsActive && position.Code == DesignerPositionCode
        select user;

    public async Task<IReadOnlyList<ProjectDesignerOption>> GetDesignersAsync(
        CancellationToken cancellationToken) =>
        await EligibleDesigners()
            .OrderBy(user => user.Name)
            .ThenBy(user => user.Id)
            .Select(user => new ProjectDesignerOption(user.Id, user.Name))
            .ToListAsync(cancellationToken);

    public Task<bool> IsEligibleDesignerAsync(Guid userId, CancellationToken cancellationToken) =>
        EligibleDesigners().AnyAsync(user => user.Id == userId, cancellationToken);

    public Task<bool> IsActiveMallAsync(Guid mallId, CancellationToken cancellationToken) =>
        dbContext.Malls.AsNoTracking().AnyAsync(
            mall => mall.Id == mallId && mall.IsActive, cancellationToken);

    public async Task<IReadOnlyList<ProjectContactOption>> GetContactsAsync(
        Guid? brandId, Guid? mallId, CancellationToken cancellationToken) =>
        await dbContext.SavedContacts.AsNoTracking()
            .Where(contact => contact.IsActive &&
                ((brandId != null && contact.BrandId == brandId) ||
                 (mallId != null && contact.MallId == mallId)))
            .OrderBy(contact => contact.Name)
            .ThenBy(contact => contact.Id)
            .Select(contact => new ProjectContactOption(
                contact.Id, contact.Name, contact.Position, contact.Phone, contact.Email))
            .ToListAsync(cancellationToken);
}
