using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SurveyWorkOrderNumbering : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.AddColumn<Guid>(
                name: "InitialSurveyProjectId",
                table: "SurveyWorkOrders",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SurveyNumber",
                table: "SurveyWorkOrders",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ActiveVisitWorkOrderId",
                table: "SurveyVisits",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "SurveyWorkOrderNumberCounters",
                columns: table => new
                {
                    ProjectId = table.Column<Guid>(type: "uuid", nullable: false),
                    LastIssuedNumber = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SurveyWorkOrderNumberCounters", x => x.ProjectId);
                    table.CheckConstraint("CK_SurveyWorkOrderNumberCounters_LastIssuedNumber", "\"LastIssuedNumber\" > 0");
                    table.ForeignKey(
                        name: "FK_SurveyWorkOrderNumberCounters_Projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "Projects",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.Sql(
                """
                WITH numbered AS (
                    SELECT
                        "Id",
                        ROW_NUMBER() OVER (
                            PARTITION BY "ProjectId"
                            ORDER BY "CreatedAt", "Id") AS sequence_number
                    FROM "SurveyWorkOrders"
                )
                UPDATE "SurveyWorkOrders" AS work_orders
                SET "SurveyNumber" = CAST(numbered.sequence_number AS integer)
                FROM numbered
                WHERE work_orders."Id" = numbered."Id";
                """);

            migrationBuilder.Sql(
                """
                WITH initial_surveys AS (
                    SELECT
                        "Id",
                        "ProjectId",
                        ROW_NUMBER() OVER (
                            PARTITION BY "ProjectId"
                            ORDER BY "CreatedAt", "Id") AS survey_order
                    FROM "SurveyWorkOrders"
                    WHERE "SurveyType" = 0
                )
                UPDATE "SurveyWorkOrders" AS work_orders
                SET "InitialSurveyProjectId" = initial_surveys."ProjectId"
                FROM initial_surveys
                WHERE work_orders."Id" = initial_surveys."Id"
                  AND initial_surveys.survey_order = 1;
                """);

            migrationBuilder.Sql(
                """
                WITH active_visits AS (
                    SELECT
                        "Id",
                        "SurveyWorkOrderId",
                        ROW_NUMBER() OVER (
                            PARTITION BY "SurveyWorkOrderId"
                            ORDER BY "CreatedAt", "Id") AS visit_order
                    FROM "SurveyVisits"
                    WHERE "Status" IN (0, 1)
                )
                UPDATE "SurveyVisits" AS visits
                SET "ActiveVisitWorkOrderId" = active_visits."SurveyWorkOrderId"
                FROM active_visits
                WHERE visits."Id" = active_visits."Id"
                  AND active_visits.visit_order = 1;
                """);

            migrationBuilder.Sql(
                """
                INSERT INTO "SurveyWorkOrderNumberCounters" ("ProjectId", "LastIssuedNumber")
                SELECT "ProjectId", MAX("SurveyNumber")
                FROM "SurveyWorkOrders"
                GROUP BY "ProjectId";
                """);

            migrationBuilder.AlterColumn<int>(
                name: "SurveyNumber",
                table: "SurveyWorkOrders",
                type: "integer",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "integer",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_InitialSurveyProjectId",
                table: "SurveyWorkOrders",
                column: "InitialSurveyProjectId",
                unique: true,
                filter: "\"InitialSurveyProjectId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_ProjectId_SurveyNumber",
                table: "SurveyWorkOrders",
                columns: new[] { "ProjectId", "SurveyNumber" },
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_SurveyWorkOrders_SurveyNumber",
                table: "SurveyWorkOrders",
                sql: "\"SurveyNumber\" > 0");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyVisits_ActiveVisitWorkOrderId",
                table: "SurveyVisits",
                column: "ActiveVisitWorkOrderId",
                unique: true,
                filter: "\"ActiveVisitWorkOrderId\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SurveyWorkOrderNumberCounters");

            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_InitialSurveyProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_ProjectId_SurveyNumber",
                table: "SurveyWorkOrders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SurveyWorkOrders_SurveyNumber",
                table: "SurveyWorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_SurveyVisits_ActiveVisitWorkOrderId",
                table: "SurveyVisits");

            migrationBuilder.DropColumn(
                name: "InitialSurveyProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.DropColumn(
                name: "SurveyNumber",
                table: "SurveyWorkOrders");

            migrationBuilder.DropColumn(
                name: "ActiveVisitWorkOrderId",
                table: "SurveyVisits");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders",
                column: "ProjectId");
        }
    }
}
