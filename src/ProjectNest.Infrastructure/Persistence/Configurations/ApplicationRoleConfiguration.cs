using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Identity;
using ProjectNest.Infrastructure.Identity;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class ApplicationRoleConfiguration : IEntityTypeConfiguration<ApplicationRole>
{
    public void Configure(EntityTypeBuilder<ApplicationRole> builder)
    {
        builder.HasData(SystemRoleCatalog.All.Select(role => new ApplicationRole
        {
            Id = role.Id,
            Name = role.Code,
            NormalizedName = role.Code,
            ConcurrencyStamp = role.Id.ToString()
        }));
    }
}
