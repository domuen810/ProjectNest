using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class GlobalSurveyWorkOrderNumbers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_ProjectId_SurveyNumber",
                table: "SurveyWorkOrders");

            migrationBuilder.CreateSequence<int>(
                name: "SurveyWorkOrderNumbers");

            migrationBuilder.Sql("""
                WITH numbered AS (
                    SELECT "Id", ROW_NUMBER() OVER (ORDER BY "CreatedAt", "Id")::integer AS number
                    FROM "SurveyWorkOrders"
                )
                UPDATE "SurveyWorkOrders" AS work_order
                SET "SurveyNumber" = numbered.number
                FROM numbered
                WHERE work_order."Id" = numbered."Id";

                SELECT setval('"SurveyWorkOrderNumbers"', COALESCE(MAX("SurveyNumber"), 0)::bigint + 1, false)
                FROM "SurveyWorkOrders";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_SurveyNumber",
                table: "SurveyWorkOrders",
                column: "SurveyNumber",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_SurveyNumber",
                table: "SurveyWorkOrders");

            migrationBuilder.DropSequence(
                name: "SurveyWorkOrderNumbers");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_ProjectId_SurveyNumber",
                table: "SurveyWorkOrders",
                columns: new[] { "ProjectId", "SurveyNumber" },
                unique: true);

            migrationBuilder.Sql("""
                INSERT INTO "SurveyWorkOrderNumberCounters" ("ProjectId", "LastIssuedNumber")
                SELECT "ProjectId", MAX("SurveyNumber")
                FROM "SurveyWorkOrders"
                GROUP BY "ProjectId"
                ON CONFLICT ("ProjectId") DO UPDATE
                SET "LastIssuedNumber" = GREATEST(
                    "SurveyWorkOrderNumberCounters"."LastIssuedNumber", EXCLUDED."LastIssuedNumber");
                """);
        }
    }
}
