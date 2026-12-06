using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using ProjectNest.Domain.Projects;
using ProjectNest.Infrastructure.Surveys;

namespace ProjectNest.Infrastructure.Persistence.Configurations;

public sealed class SurveyWorkOrderNumberCounterConfiguration
    : IEntityTypeConfiguration<SurveyWorkOrderNumberCounter>
{
    public void Configure(EntityTypeBuilder<SurveyWorkOrderNumberCounter> builder)
    {
        builder.ToTable(
            "SurveyWorkOrderNumberCounters",
            table => table.HasCheckConstraint(
                "CK_SurveyWorkOrderNumberCounters_LastIssuedNumber",
                "\"LastIssuedNumber\" > 0"));
        builder.HasKey(counter => counter.ProjectId);
        builder.Property(counter => counter.LastIssuedNumber).IsRequired();
        builder.HasOne<Project>()
            .WithMany()
            .HasForeignKey(counter => counter.ProjectId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
