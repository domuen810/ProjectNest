using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class SurveyWorkOrderLifecycle : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM "SurveyWorkOrders"
                        WHERE "Status" IN (0, 1)
                        GROUP BY "ProjectId" HAVING COUNT(*) > 1
                    ) THEN
                        RAISE EXCEPTION 'Resolve projects with multiple unfinished survey work orders before applying this migration.';
                    END IF;
                    IF EXISTS (
                        SELECT 1 FROM "SurveyVisits"
                        GROUP BY "SurveyWorkOrderId" HAVING COUNT(*) > 1
                    ) THEN
                        RAISE EXCEPTION 'Visit types cannot be inferred for work orders with multiple visits; resolve their history before applying this migration.';
                    END IF;
                END $$;
                """);

            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_InitialSurveyProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_SurveyVisits_ActiveVisitWorkOrderId",
                table: "SurveyVisits");

            migrationBuilder.DropIndex(
                name: "IX_SurveyVisits_SurveyWorkOrderId",
                table: "SurveyVisits");

            migrationBuilder.DropColumn(
                name: "InitialSurveyProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.DropColumn(
                name: "ActiveVisitWorkOrderId",
                table: "SurveyVisits");

            migrationBuilder.AddColumn<int>(
                name: "StatusBeforePause",
                table: "SurveyWorkOrders",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "SurveyType",
                table: "SurveyVisits",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.Sql(
                """
                UPDATE "SurveyVisits" AS visits
                SET "SurveyType" = work_orders."SurveyType"
                FROM "SurveyWorkOrders" AS work_orders
                WHERE visits."SurveyWorkOrderId" = work_orders."Id";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders",
                column: "ProjectId",
                unique: true,
                filter: "\"Status\" IN (0, 1, 4)");

            migrationBuilder.AddCheckConstraint(
                name: "CK_SurveyWorkOrders_PauseState",
                table: "SurveyWorkOrders",
                sql: "(\"Status\" = 4 AND \"StatusBeforePause\" IS NOT NULL AND \"StatusBeforePause\" IN (0, 1)) OR (\"Status\" <> 4 AND \"StatusBeforePause\" IS NULL)");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyVisits_SurveyWorkOrderId",
                table: "SurveyVisits",
                column: "SurveyWorkOrderId",
                unique: true,
                filter: "\"Status\" IN (0, 1)");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyVisits_SurveyWorkOrderId_SurveyType",
                table: "SurveyVisits",
                columns: new[] { "SurveyWorkOrderId", "SurveyType" },
                unique: true,
                filter: "\"SurveyType\" = 0 AND \"Status\" <> 3");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                DO $$
                BEGIN
                    IF EXISTS (SELECT 1 FROM "SurveyWorkOrders" WHERE "Status" = 4) THEN
                        RAISE EXCEPTION 'Paused survey work orders must be resumed before rollback.';
                    END IF;
                    IF EXISTS (
                        SELECT 1 FROM "SurveyWorkOrders"
                        WHERE "SurveyType" = 0
                        GROUP BY "ProjectId" HAVING COUNT(*) > 1
                    ) THEN
                        RAISE EXCEPTION 'The previous schema cannot represent multiple Initial Survey work orders per project.';
                    END IF;
                    IF EXISTS (
                        SELECT 1 FROM "SurveyVisits" AS visits
                        JOIN "SurveyWorkOrders" AS work_orders ON work_orders."Id" = visits."SurveyWorkOrderId"
                        WHERE visits."SurveyType" <> work_orders."SurveyType"
                    ) THEN
                        RAISE EXCEPTION 'Rollback would discard Visit type information.';
                    END IF;
                END $$;
                """);

            migrationBuilder.DropIndex(
                name: "IX_SurveyWorkOrders_ProjectId",
                table: "SurveyWorkOrders");

            migrationBuilder.DropCheckConstraint(
                name: "CK_SurveyWorkOrders_PauseState",
                table: "SurveyWorkOrders");

            migrationBuilder.DropIndex(
                name: "IX_SurveyVisits_SurveyWorkOrderId",
                table: "SurveyVisits");

            migrationBuilder.DropIndex(
                name: "IX_SurveyVisits_SurveyWorkOrderId_SurveyType",
                table: "SurveyVisits");

            migrationBuilder.DropColumn(
                name: "StatusBeforePause",
                table: "SurveyWorkOrders");

            migrationBuilder.DropColumn(
                name: "SurveyType",
                table: "SurveyVisits");

            migrationBuilder.AddColumn<Guid>(
                name: "InitialSurveyProjectId",
                table: "SurveyWorkOrders",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ActiveVisitWorkOrderId",
                table: "SurveyVisits",
                type: "uuid",
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE "SurveyWorkOrders"
                SET "InitialSurveyProjectId" = "ProjectId"
                WHERE "SurveyType" = 0;
                UPDATE "SurveyVisits"
                SET "ActiveVisitWorkOrderId" = "SurveyWorkOrderId"
                WHERE "Status" IN (0, 1);
                """);

            migrationBuilder.CreateIndex(
                name: "IX_SurveyWorkOrders_InitialSurveyProjectId",
                table: "SurveyWorkOrders",
                column: "InitialSurveyProjectId",
                unique: true,
                filter: "\"InitialSurveyProjectId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyVisits_ActiveVisitWorkOrderId",
                table: "SurveyVisits",
                column: "ActiveVisitWorkOrderId",
                unique: true,
                filter: "\"ActiveVisitWorkOrderId\" IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_SurveyVisits_SurveyWorkOrderId",
                table: "SurveyVisits",
                column: "SurveyWorkOrderId");
        }
    }
}
