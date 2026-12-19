using ProjectNest.Domain.Contacts;

namespace ProjectNest.Application.Contacts;

public sealed record ContactDetails(
    string Name, string? Position, string? Phone, string? Email);

public sealed record ContactInput(Guid? BrandId, Guid? MallId, string Name, string? Position, string? Phone, string? Email);

public interface IContactService
{
    Task<SavedContact> CreateAsync(ContactInput input, CancellationToken ct);
    Task<SavedContact?> UpdateAsync(Guid id, ContactDetails input, CancellationToken ct);
    Task<SavedContact?> SetActiveAsync(Guid id, bool active, CancellationToken ct);
}
