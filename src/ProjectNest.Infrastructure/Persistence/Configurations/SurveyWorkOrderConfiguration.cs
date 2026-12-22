using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Files;
using ProjectNest.Domain.Identity;
using ProjectNest.Domain.Projects;
using ProjectNest.Domain.Surveys;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class SurveyWorkOrderConfiguration : IEntityTypeConfiguration<SurveyWorkOrder>
{
    public void Configure(EntityTypeBuilder<SurveyWorkOrder> builder)
    {
        builder.ToTable(
            "SurveyWorkOrders",
            table =>
            {
                table.HasCheckConstraint(
                    "CK_SurveyWorkOrders_SurveyNumber",
                    "\"SurveyNumber\" > 0");
                table.HasCheckConstraint(
                    "CK_SurveyWorkOrders_PauseState",
                    "(\"Status\" = 4 AND \"StatusBeforePause\" IS NOT NULL AND \"StatusBeforePause\" IN (0, 1)) OR " +
                    "(\"Status\" <> 4 AND \"StatusBeforePause\" IS NULL)");
            });
        builder.HasKey(order => order.Id);

        builder.Property(order => order.ProjectId).IsRequired();
        builder.Property(order => order.SurveyNumber).IsRequired();
        builder.Property(order => order.SurveyType).IsRequired();
        builder.Property(order => order.Status).IsRequired();
        builder.Property(order => order.StatusBeforePause);
        builder.Property(order => order.CreatedByUserId).IsRequired();
        builder.Property(order => order.CreatedAt).IsRequired();
        builder.Property(order => order.UpdatedByUserId).IsRequired();
        builder.Property(order => order.UpdatedAt).IsRequired();
        builder.Property(order => order.Version).IsConcurrencyToken().ValueGeneratedNever();
        builder.HasIndex(order => new { order.ProjectId, order.SurveyNumber })
            .IsUnique();
        builder.HasIndex(order => order.ProjectId)
            .IsUnique()
            .HasFilter($"\"Status\" <> {(int)SurveyWorkOrderStatus.Cancelled}");

        builder.HasOne<Project>()
            .WithMany()
            .HasForeignKey(order => order.ProjectId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<StoredFile>()
            .WithMany()
            .HasForeignKey(order => order.FinalSurveyReportFileId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(order => order.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(order => order.UpdatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasMany(order => order.Visits)
            .WithOne()
            .HasForeignKey(visit => visit.SurveyWorkOrderId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
