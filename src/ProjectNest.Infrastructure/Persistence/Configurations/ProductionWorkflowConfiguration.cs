using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class ProductionWorkflowConfiguration :
    IEntityTypeConfiguration<ProductionWorkshopEvent>, IEntityTypeConfiguration<ProductionMilestone>,
    IEntityTypeConfiguration<ProductionWorkshopPhoto>
{
    public void Configure(EntityTypeBuilder<ProductionWorkshopPhoto> builder)
    {
        builder.HasKey(photo => photo.StoredFileId);
        builder.HasOne<StoredFile>().WithOne().HasForeignKey<ProductionWorkshopPhoto>(photo => photo.StoredFileId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ProductionStageProgress>().WithMany().HasForeignKey(photo => photo.ProductionStageProgressId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ReworkRecord>().WithMany().HasForeignKey(photo => photo.ReworkRecordId)
            .OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<ProductionWorkshopEvent> builder)
    {
        builder.HasKey(entry => entry.Id);
        builder.HasOne<ProductionStageProgress>().WithMany().HasForeignKey(entry => entry.ProductionStageProgressId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(entry => entry.ActorId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(entry => entry.AssigneeId).OnDelete(DeleteBehavior.Restrict);
    }

    public void Configure(EntityTypeBuilder<ProductionMilestone> builder)
    {
        builder.HasKey(entry => entry.Id);
        builder.HasOne<ProductionOrder>().WithMany().HasForeignKey(entry => entry.ProductionOrderId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(entry => entry.RecordedByUserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(entry => new { entry.ProductionOrderId, entry.Type }).IsUnique()
            .HasFilter($"\"Type\" <> {(int)ProductionMilestoneType.Preassembly}");
    }
}
