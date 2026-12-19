using Microsoft.EntityFrameworkCore;
using ProjectNest.Application.Contacts;
using ProjectNest.Domain.Contacts;
using ProjectNest.Infrastructure.Persistence;

namespace ProjectNest.Infrastructure.Contacts;

public sealed class EfContactService(ProjectNestDbContext db) : IContactService
{
    public async Task<SavedContact> CreateAsync(ContactInput input, CancellationToken ct)
    {
        if (input.BrandId.HasValue == input.MallId.HasValue ||
            (input.BrandId.HasValue && !await db.Brands.AnyAsync(b => b.Id == input.BrandId && b.IsActive, ct)) ||
            (input.MallId.HasValue && !await db.Malls.AnyAsync(m => m.Id == input.MallId && m.IsActive, ct)))
            throw new ArgumentException("Select one active brand or mall.");
        var contact = new SavedContact(input.BrandId, input.MallId, input.Name, input.Position, input.Phone, input.Email);
        db.SavedContacts.Add(contact);
        await db.SaveChangesAsync(ct);
        return contact;
    }

    public async Task<SavedContact?> UpdateAsync(Guid id, ContactDetails input, CancellationToken ct)
    {
        var contact = await db.SavedContacts.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (contact == null) return null;
        contact.UpdateDetails(input.Name, input.Position, input.Phone, input.Email);
        await db.SaveChangesAsync(ct);
        return contact;
    }

    public async Task<SavedContact?> SetActiveAsync(Guid id, bool active, CancellationToken ct)
    {
        var contact = await db.SavedContacts.SingleOrDefaultAsync(c => c.Id == id, ct);
        if (contact == null) return null;
        if (active) contact.Reactivate();
        else contact.Deactivate();
        await db.SaveChangesAsync(ct);
        return contact;
    }
}
