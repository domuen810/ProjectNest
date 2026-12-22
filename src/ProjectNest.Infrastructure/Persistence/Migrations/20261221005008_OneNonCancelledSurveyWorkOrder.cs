using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class OneNonCancelledSurveyWorkOrder : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM "SurveyWorkOrders"
                        WHERE "Status" <> 3
                        GROUP BY "ProjectId"
                        HAVING COUNT(*) > 1
                    ) THEN
                        RAISE EXCEPTION 'Resolve projects with multiple non-cancelled survey work orders before applying this migration.';
                    END IF;
                END $$;
                """);

            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders",
                column: "ProjectId",
                unique: true,
                filter: "\"Status\" <> 3");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders",
                column: "ProjectId",
                unique: true,
                filter: "\"Status\" IN (0, 1, 4)");
        }
    }
}
