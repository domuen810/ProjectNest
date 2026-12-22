using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProductionWorkshopAndInspections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "ConfirmedAt",
                table: "ProductionStageProgress",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "ProductionStageProgress",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ResponsibleUserId",
                table: "ProductionStageProgress",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Notes",
                table: "ProductionProgressHistory",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ProductionMilestones",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductionOrderId = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    Outcome = table.Column<int>(type: "integer", nullable: false),
                    RecordedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    RecordedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Note = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductionMilestones", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProductionMilestones_ProductionOrders_ProductionOrderId",
                        column: x => x.ProductionOrderId,
                        principalTable: "ProductionOrders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionMilestones_Users_RecordedByUserId",
                        column: x => x.RecordedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ProductionWorkshopEvents",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    ProductionStageProgressId = table.Column<Guid>(type: "uuid", nullable: false),
                    Type = table.Column<int>(type: "integer", nullable: false),
                    ActorId = table.Column<Guid>(type: "uuid", nullable: false),
                    AssigneeId = table.Column<Guid>(type: "uuid", nullable: true),
                    RecordedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProductionWorkshopEvents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ProductionWorkshopEvents_ProductionStageProgress_Production~",
                        column: x => x.ProductionStageProgressId,
                        principalTable: "ProductionStageProgress",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionWorkshopEvents_Users_ActorId",
                        column: x => x.ActorId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProductionWorkshopEvents_Users_AssigneeId",
                        column: x => x.AssigneeId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ProductionStageProgress_ResponsibleUserId",
                table: "ProductionStageProgress",
                column: "ResponsibleUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionMilestones_ProductionOrderId_Type",
                table: "ProductionMilestones",
                columns: new[] { "ProductionOrderId", "Type" },
                unique: true,
                filter: "\"Type\" <> 0");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionMilestones_RecordedByUserId",
                table: "ProductionMilestones",
                column: "RecordedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionWorkshopEvents_ActorId",
                table: "ProductionWorkshopEvents",
                column: "ActorId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionWorkshopEvents_AssigneeId",
                table: "ProductionWorkshopEvents",
                column: "AssigneeId");

            migrationBuilder.CreateIndex(
                name: "IX_ProductionWorkshopEvents_ProductionStageProgressId",
                table: "ProductionWorkshopEvents",
                column: "ProductionStageProgressId");

            migrationBuilder.AddForeignKey(
                name: "FK_ProductionStageProgress_Users_ResponsibleUserId",
                table: "ProductionStageProgress",
                column: "ResponsibleUserId",
                principalTable: "Users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ProductionStageProgress_Users_ResponsibleUserId",
                table: "ProductionStageProgress");

            migrationBuilder.DropTable(
                name: "ProductionMilestones");

            migrationBuilder.DropTable(
                name: "ProductionWorkshopEvents");

            migrationBuilder.DropIndex(
                name: "IX_ProductionStageProgress_ResponsibleUserId",
                table: "ProductionStageProgress");

            migrationBuilder.DropColumn(
                name: "ConfirmedAt",
                table: "ProductionStageProgress");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "ProductionStageProgress");

            migrationBuilder.DropColumn(
                name: "ResponsibleUserId",
                table: "ProductionStageProgress");

            migrationBuilder.DropColumn(
                name: "Notes",
                table: "ProductionProgressHistory");
        }
    }
}
