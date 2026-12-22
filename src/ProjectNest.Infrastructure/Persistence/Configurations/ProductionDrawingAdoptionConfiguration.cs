using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Drawings;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Production;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class ProductionDrawingAdoptionConfiguration : IEntityTypeConfiguration<ProductionDrawingAdoption>
{
    public void Configure(EntityTypeBuilder<ProductionDrawingAdoption> builder)
    {
        builder.HasKey(adoption => adoption.Id);
        builder.HasOne<ProductionOrder>().WithMany().HasForeignKey(a => a.ProductionOrderId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<DrawingRevision>().WithMany().HasForeignKey(a => a.PreviousRevisionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<DrawingRevision>().WithMany().HasForeignKey(a => a.AdoptedRevisionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>().WithMany().HasForeignKey(a => a.AdoptedByUserId).OnDelete(DeleteBehavior.Restrict);
    }
}
