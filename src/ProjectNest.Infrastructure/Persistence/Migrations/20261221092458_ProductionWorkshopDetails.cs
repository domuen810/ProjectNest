using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProductionWorkshopDetails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ActualStartedAt",
                table: "ProductionStageProgress",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "ExpectedCompletionDate",
                table: "ProductionStageProgress",
                type: "date",
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE "ProductionStageProgress" AS progress
                SET "ActualStartedAt" = starts."StartedAt"
                FROM (
                    SELECT "ProductionStageProgressId", MIN("ChangedAt") AS "StartedAt"
                    FROM "ProductionProgressHistory"
                    WHERE "PreviousStatus" = 0 AND "NewStatus" = 1
                    GROUP BY "ProductionStageProgressId"
                ) AS starts
                WHERE progress."Id" = starts."ProductionStageProgressId";
                """);

            migrationBuilder.CreateTable(
                name: "ProductionWorkshopPhotos",
                columns: table => new
                {
                    StoredFileId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductionStageProgressId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductionWorkshopPhotos", x => x.StoredFileId);
                    table.ForeignKey(
                        name: "FK_ProductionWorkshopPhotos_ProductionStageProgress_Production~",
                        column: x => x.ProductionStageProgressId,
                        principalTable: "ProductionStageProgress",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionWorkshopPhotos_StoredFiles_StoredFileId",
                        column: x => x.StoredFileId,
                        principalTable: "StoredFiles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ProductionWorkshopPhotos_ProductionStageProgressId",
                table: "ProductionWorkshopPhotos",
                column: "ProductionStageProgressId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ProductionWorkshopPhotos");

            migrationBuilder.DropColumn(
                name: "ActualStartedAt",
                table: "ProductionStageProgress");

            migrationBuilder.DropColumn(
                name: "ExpectedCompletionDate",
                table: "ProductionStageProgress");
        }
    }
}
