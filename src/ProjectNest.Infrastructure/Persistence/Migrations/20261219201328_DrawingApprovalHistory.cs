using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DrawingApprovalHistory : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_DesignApprovals",
                table: "DesignApprovals");

            migrationBuilder.AddPrimaryKey(
                name: "PK_DesignApprovals",
                table: "DesignApprovals",
                columns: new[] { "ProjectId", "DrawingRevisionId" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropPrimaryKey(
                name: "PK_DesignApprovals",
                table: "DesignApprovals");

            migrationBuilder.AddPrimaryKey(
                name: "PK_DesignApprovals",
                table: "DesignApprovals",
                column: "ProjectId");
        }
    }
}
