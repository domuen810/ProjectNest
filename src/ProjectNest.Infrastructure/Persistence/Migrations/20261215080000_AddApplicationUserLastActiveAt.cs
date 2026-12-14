using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ProjectNest.Infrastructure.Persistence;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations;

[DbContext(typeof(ProjectNestDbContext))]
[Migration("20261215080000_AddApplicationUserLastActiveAt")]
public sealed class AddApplicationUserLastActiveAt : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTime>(
            name: "LastActiveAt",
            table: "AspNetUsers",
            type: "timestamp with time zone",
            nullable: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "LastActiveAt",
            table: "AspNetUsers");
    }
}
