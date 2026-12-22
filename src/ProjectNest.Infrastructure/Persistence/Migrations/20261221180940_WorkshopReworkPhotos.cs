using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WorkshopReworkPhotos : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ReworkRecordId",
                table: "ProductionWorkshopPhotos",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_ProductionWorkshopPhotos_ReworkRecordId",
                table: "ProductionWorkshopPhotos",
                column: "ReworkRecordId");

            migrationBuilder.AddForeignKey(
                name: "FK_ProductionWorkshopPhotos_ReworkRecords_ReworkRecordId",
                table: "ProductionWorkshopPhotos",
                column: "ReworkRecordId",
                principalTable: "ReworkRecords",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ProductionWorkshopPhotos_ReworkRecords_ReworkRecordId",
                table: "ProductionWorkshopPhotos");

            migrationBuilder.DropIndex(
                name: "IX_ProductionWorkshopPhotos_ReworkRecordId",
                table: "ProductionWorkshopPhotos");

            migrationBuilder.DropColumn(
                name: "ReworkRecordId",
                table: "ProductionWorkshopPhotos");
        }
    }
}
