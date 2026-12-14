using Microsoft.AspNetCore.Identity;

namespace ProjectNest.Infrastructure.Identity;

public sealed class ApplicationUser : IdentityUser<Guid>
{
    public DateTime? LastActiveAt { get; set; }
}
