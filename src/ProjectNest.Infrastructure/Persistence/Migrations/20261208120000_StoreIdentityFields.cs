using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using ProjectNest.Infrastructure.Persistence;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations;

[DbContext(typeof(ProjectNestDbContext))]
[Migration("20261208120000_StoreIdentityFields")]
public partial class StoreIdentityFields : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "StoreCode", table: "Stores", type: "text", nullable: true);
        migrationBuilder.AddColumn<string>(
            name: "UnitNumber", table: "Stores", type: "text", nullable: true);
        migrationBuilder.AddColumn<int>(
            name: "StoreType", table: "Stores", type: "integer", nullable: true);

        migrationBuilder.CreateIndex(
            name: "IX_Stores_StoreCode",
            table: "Stores",
            column: "StoreCode",
            unique: true,
            filter: "\"StoreCode\" IS NOT NULL");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropIndex(name: "IX_Stores_StoreCode", table: "Stores");
        migrationBuilder.DropColumn(name: "StoreCode", table: "Stores");
        migrationBuilder.DropColumn(name: "UnitNumber", table: "Stores");
        migrationBuilder.DropColumn(name: "StoreType", table: "Stores");
    }
}
