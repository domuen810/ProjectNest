using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ProjectNest.Infrastructure.Persistence;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations;

[DbContext(typeof(ProjectNestDbContext))]
[Migration("20261208130000_RemoveVisitOccasionConstraint")]
public sealed class RemoveVisitOccasionConstraint : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(
            name: "IX_SurveyVisits_SurveyWorkOrderId_SurveyType",
            table: "SurveyVisits");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateIndex(
            name: "IX_SurveyVisits_SurveyWorkOrderId_SurveyType",
            table: "SurveyVisits",
            columns: new[] { "SurveyWorkOrderId", "SurveyType" },
            unique: true,
            filter: "\"SurveyType\" = 0 AND \"Status\" <> 3");
    }
}
