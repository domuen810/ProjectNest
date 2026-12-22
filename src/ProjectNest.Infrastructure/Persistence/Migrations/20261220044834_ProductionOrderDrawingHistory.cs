using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProductionOrderDrawingHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM "ProductionOrders"
                        GROUP BY "ProjectId" HAVING COUNT(*) > 1
                    ) THEN
                        RAISE EXCEPTION 'Reconcile projects with multiple production orders before applying this migration.';
                    END IF;
                END $$;
                """);

            migrationBuilder.DropIndex(
                name: "IX_ProductionOrders_ProjectId_OrderNumber",
                table: "ProductionOrders");

            migrationBuilder.CreateTable(
                name: "ProductionDrawingAdoptions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductionOrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    PreviousRevisionId = table.Column<Guid>(type: "uuid", nullable: false),
                    AdoptedRevisionId = table.Column<Guid>(type: "uuid", nullable: false),
                    AdoptedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    AdoptedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductionDrawingAdoptions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProductionDrawingAdoptions_DrawingRevisions_AdoptedRevision~",
                        column: x => x.AdoptedRevisionId,
                        principalTable: "DrawingRevisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionDrawingAdoptions_DrawingRevisions_PreviousRevisio~",
                        column: x => x.PreviousRevisionId,
                        principalTable: "DrawingRevisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionDrawingAdoptions_ProductionOrders_ProductionOrder~",
                        column: x => x.ProductionOrderId,
                        principalTable: "ProductionOrders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionDrawingAdoptions_Users_AdoptedByUserId",
                        column: x => x.AdoptedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ProductionOrders_ProjectId",
                table: "ProductionOrders",
                column: "ProjectId",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ProductionDrawingAdoptions_AdoptedByUserId",
                table: "ProductionDrawingAdoptions",
                column: "AdoptedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionDrawingAdoptions_AdoptedRevisionId",
                table: "ProductionDrawingAdoptions",
                column: "AdoptedRevisionId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionDrawingAdoptions_PreviousRevisionId",
                table: "ProductionDrawingAdoptions",
                column: "PreviousRevisionId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionDrawingAdoptions_ProductionOrderId",
                table: "ProductionDrawingAdoptions",
                column: "ProductionOrderId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ProductionDrawingAdoptions");

            migrationBuilder.DropIndex(
                name: "IX_ProductionOrders_ProjectId",
                table: "ProductionOrders");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionOrders_ProjectId_OrderNumber",
                table: "ProductionOrders",
                columns: new[] { "ProjectId", "OrderNumber" },
                unique: true);
        }
    }
}
