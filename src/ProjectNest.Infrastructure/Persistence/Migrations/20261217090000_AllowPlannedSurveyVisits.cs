using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations;

[DbContext(typeof(ProjectNestDbContext))]
[Migration("20261217090000_AllowPlannedSurveyVisits")]
public sealed class AllowPlannedSurveyVisits : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        ReplaceVisitIndex(migrationBuilder, "\"Status\" = 1");

    protected override void Down(MigrationBuilder migrationBuilder) =>
        ReplaceVisitIndex(migrationBuilder, "\"Status\" IN (0, 1)");

    private static void ReplaceVisitIndex(MigrationBuilder migrationBuilder, string filter)
    {
        const string index = "IX_SurveyVisits_SurveyWorkOrderId";
        migrationBuilder.DropIndex(name: index, table: "SurveyVisits");
        migrationBuilder.CreateIndex(
            name: index,
            table: "SurveyVisits",
            column: "SurveyWorkOrderId",
            unique: true,
            filter: filter);
    }
}
