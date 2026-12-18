using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Projects;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class DesignApprovalConfiguration : IEntityTypeConfiguration<DesignApproval>
{
    public void Configure(EntityTypeBuilder<DesignApproval> builder)
    {
        builder.HasKey(item => item.ProjectId);
        builder.HasOne<Project>().WithOne().HasForeignKey<DesignApproval>(item => item.ProjectId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.ApprovedByUserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<DrawingRevision>().WithMany().HasForeignKey(item => item.DrawingRevisionId).OnDelete(DeleteBehavior.Restrict);
    }
}
