using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Identity;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class UserMilestonePermissionConfiguration
    : IEntityTypeConfiguration<UserMilestonePermission>
{
    public void Configure(EntityTypeBuilder<UserMilestonePermission> builder)
    {
        builder.ToTable("UserMilestonePermissions");
        builder.HasKey(permission => new { permission.UserId, permission.PermissionCode });
        builder.Property(permission => permission.PermissionCode).IsRequired();
        builder.HasOne<User>()
            .WithMany(user => user.MilestonePermissions)
            .HasForeignKey(permission => permission.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
