using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class ProjectDesignApprovalAndWorkshops : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                INSERT INTO "Workshops" ("Id", "Name", "IsActive")
                SELECT gen_random_uuid(), trade, TRUE
                FROM unnest(ARRAY['Carpentry','Painting','Glass','Metal','Electrical','Pre-assembly','Packing & Shipping']) AS trade
                WHERE NOT EXISTS (SELECT 1 FROM "Workshops" w WHERE w."Name" = trade);
                """);

            migrationBuilder.CreateTable(
                name: "DesignApprovals",
                columns: table => new
                {
                    ProjectId = table.Column<Guid>(type: "uuid", nullable: false),
                    ApprovedByUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ApprovedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    DrawingRevisionId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DesignApprovals", x => x.ProjectId);
                    table.ForeignKey(
                        name: "FK_DesignApprovals_DrawingRevisions_DrawingRevisionId",
                        column: x => x.DrawingRevisionId,
                        principalTable: "DrawingRevisions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DesignApprovals_Projects_ProjectId",
                        column: x => x.ProjectId,
                        principalTable: "Projects",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DesignApprovals_Users_ApprovedByUserId",
                        column: x => x.ApprovedByUserId,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_DesignApprovals_ApprovedByUserId",
                table: "DesignApprovals",
                column: "ApprovedByUserId");

            migrationBuilder.CreateIndex(
                name: "IX_DesignApprovals_DrawingRevisionId",
                table: "DesignApprovals",
                column: "DrawingRevisionId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "DesignApprovals");
        }
    }
}
