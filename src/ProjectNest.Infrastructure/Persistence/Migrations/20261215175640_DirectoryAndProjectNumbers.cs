using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class DirectoryAndProjectNumbers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Stores_BrandId",
                table: "Stores");

            migrationBuilder.DropIndex(
                name: "IX_Stores_StoreCode",
                table: "Stores");

            migrationBuilder.Sql("""
                LOCK TABLE "Brands", "Malls", "Projects" IN SHARE ROW EXCLUSIVE MODE;
                ALTER TABLE "Malls" ADD COLUMN "Code" text;
                UPDATE "Malls" m SET "Code" = c.code FROM (VALUES
                    ('Harbor Point','Lakeside','HBR'), ('Cedar Square','Northbridge','CED'),
                    ('The Meridian Galleries and Riverside Promenade','Riverside','MER'),
                    ('Maple Court','Westhaven','MAP'), ('Orchid District Central','Eastford','ODC'),
                    ('Plaza 66','Shanghai','P66'), ('SKP Beijing','Beijing','SKP'),
                    ('Taikoo Li Chengdu','Chengdu','TLC'), ('TaiKoo Hui','Guangzhou','TKH'),
                    ('Harbour City','Hong Kong','HC'), ('IFS Chengdu','Chengdu','IFS'),
                    ('MixC Shenzhen','Shenzhen','MIXC'), ('Mall A','Sample City','MALLA')
                ) c(name,city,code) WHERE lower(btrim(m."Name")) = lower(c.name)
                    AND lower(btrim(m."City")) = lower(c.city);
                DO $$
                BEGIN
                    IF EXISTS (SELECT FROM "Malls" WHERE "Code" IS NULL) THEN
                        RAISE EXCEPTION 'Supply a reviewed Mall Code mapping for every existing Mall before migration.';
                    END IF;
                    IF EXISTS (SELECT FROM "Stores" WHERE "ShopNumber" IS NULL OR "ShopNumber" !~ '[^[:space:]]') THEN
                        RAISE EXCEPTION 'Resolve missing Shop Numbers before migration. Check the development cleanup script for test fixtures.';
                    END IF;
                END $$;
                ALTER TABLE "Malls" ALTER COLUMN "Code" SET NOT NULL;
                UPDATE "Brands" SET "Code" = upper(btrim("Code"));
                UPDATE "Stores" SET "ShopNumber" = regexp_replace("ShopNumber", '^[[:space:]]+|[[:space:]]+$', '', 'g');
                UPDATE "Stores" s SET "StoreCode" = b."Code" || '-' || m."Code" || '-' || upper(s."ShopNumber")
                FROM "Brands" b, "Malls" m WHERE b."Id" = s."BrandId" AND m."Id" = s."MallId";
                ALTER TABLE "Stores" ALTER COLUMN "StoreCode" SET NOT NULL, ALTER COLUMN "ShopNumber" SET NOT NULL;
                DROP SEQUENCE "StoreCodeSequence";
                """);

            migrationBuilder.AddColumn<string>(
                name: "SiteAccess",
                table: "Malls",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "NormalizedShopNumber",
                table: "Stores",
                type: "text",
                nullable: true,
                computedColumnSql: "upper(btrim(\"ShopNumber\"))",
                stored: true);

            migrationBuilder.CreateTable(
                name: "DirectoryFiles",
                columns: table => new
                {
                    StoredFileId = table.Column<Guid>(type: "uuid", nullable: false),
                    BrandId = table.Column<Guid>(type: "uuid", nullable: true),
                    MallId = table.Column<Guid>(type: "uuid", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_DirectoryFiles", x => x.StoredFileId);
                    table.CheckConstraint("CK_DirectoryFiles_OneOwner", "num_nonnulls(\"BrandId\", \"MallId\") = 1");
                    table.ForeignKey(
                        name: "FK_DirectoryFiles_Brands_BrandId",
                        column: x => x.BrandId,
                        principalTable: "Brands",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DirectoryFiles_Malls_MallId",
                        column: x => x.MallId,
                        principalTable: "Malls",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_DirectoryFiles_StoredFiles_StoredFileId",
                        column: x => x.StoredFileId,
                        principalTable: "StoredFiles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ProjectNumberCounters",
                columns: table => new
                {
                    BrandId = table.Column<Guid>(type: "uuid", nullable: false),
                    MallId = table.Column<Guid>(type: "uuid", nullable: false),
                    Year = table.Column<int>(type: "integer", nullable: false),
                    LastValue = table.Column<long>(type: "bigint", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ProjectNumberCounters", x => new { x.BrandId, x.MallId, x.Year });
                    table.ForeignKey(
                        name: "FK_ProjectNumberCounters_Brands_BrandId",
                        column: x => x.BrandId,
                        principalTable: "Brands",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ProjectNumberCounters_Malls_MallId",
                        column: x => x.MallId,
                        principalTable: "Malls",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.Sql("""
                CREATE TEMP TABLE numbered_projects ON COMMIT DROP AS
                WITH inputs AS (
                    SELECT p."Id", s."BrandId", s."MallId", p."CreatedAt",
                        extract(year FROM p."CreatedAt" AT TIME ZONE 'Pacific/Auckland')::integer AS year,
                        b."Code" || '-' || m."Code" AS prefix
                    FROM "Projects" p JOIN "Stores" s ON s."Id" = p."StoreId"
                    JOIN "Brands" b ON b."Id" = s."BrandId" JOIN "Malls" m ON m."Id" = s."MallId"
                )
                SELECT *, row_number() OVER (PARTITION BY "BrandId", "MallId", year ORDER BY "CreatedAt", "Id") AS seq
                FROM inputs;
                INSERT INTO "ProjectNumberCounters" ("BrandId", "MallId", "Year", "LastValue")
                SELECT "BrandId", "MallId", year, max(seq) FROM numbered_projects GROUP BY "BrandId", "MallId", year;
                -- Avoid collisions with old numbers during the rewrite.
                UPDATE "Projects" SET "ProjectNumber" = 'migration-' || "Id"::text;
                UPDATE "Projects" p SET "ProjectNumber" = n.prefix || '-' || n.year::text || '-' ||
                    lpad(n.seq::text, greatest(3, length(n.seq::text)), '0')
                FROM numbered_projects n WHERE p."Id" = n."Id";
                """);

            migrationBuilder.CreateIndex(
                name: "IX_Stores_BrandId_MallId_NormalizedShopNumber",
                table: "Stores",
                columns: new[] { "BrandId", "MallId", "NormalizedShopNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_Stores_StoreCode",
                table: "Stores",
                column: "StoreCode",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Stores_ShopNumber",
                table: "Stores",
                sql: "\"ShopNumber\" ~ '[^[:space:]]'");

            migrationBuilder.CreateIndex(
                name: "IX_Malls_Code",
                table: "Malls",
                column: "Code",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Malls_Code",
                table: "Malls",
                sql: "\"Code\" ~ '^[A-Z0-9]+$'");

            migrationBuilder.CreateIndex(
                name: "IX_Brands_Code",
                table: "Brands",
                column: "Code",
                unique: true);

            migrationBuilder.AddCheckConstraint(
                name: "CK_Brands_Code",
                table: "Brands",
                sql: "\"Code\" ~ '^[A-Z0-9]+$'");

            migrationBuilder.CreateIndex(
                name: "IX_DirectoryFiles_BrandId",
                table: "DirectoryFiles",
                column: "BrandId");

            migrationBuilder.CreateIndex(
                name: "IX_DirectoryFiles_MallId",
                table: "DirectoryFiles",
                column: "MallId");

            migrationBuilder.CreateIndex(
                name: "IX_ProjectNumberCounters_MallId",
                table: "ProjectNumberCounters",
                column: "MallId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Old business numbers cannot be reconstructed from the new format.
            // Restore the pre-migration backup for an exact data rollback.
            migrationBuilder.Sql("""CREATE SEQUENCE "StoreCodeSequence" AS bigint START WITH 1;""");

            migrationBuilder.DropTable(
                name: "DirectoryFiles");

            migrationBuilder.DropTable(
                name: "ProjectNumberCounters");

            migrationBuilder.DropIndex(
                name: "IX_Stores_BrandId_MallId_NormalizedShopNumber",
                table: "Stores");

            migrationBuilder.DropIndex(
                name: "IX_Stores_StoreCode",
                table: "Stores");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Stores_ShopNumber",
                table: "Stores");

            migrationBuilder.DropIndex(
                name: "IX_Malls_Code",
                table: "Malls");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Malls_Code",
                table: "Malls");

            migrationBuilder.DropIndex(
                name: "IX_Brands_Code",
                table: "Brands");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Brands_Code",
                table: "Brands");

            migrationBuilder.DropColumn(
                name: "NormalizedShopNumber",
                table: "Stores");

            migrationBuilder.DropColumn(
                name: "Code",
                table: "Malls");

            migrationBuilder.DropColumn(
                name: "SiteAccess",
                table: "Malls");

            migrationBuilder.AlterColumn<string>(
                name: "StoreCode",
                table: "Stores",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.AlterColumn<string>(
                name: "ShopNumber",
                table: "Stores",
                type: "text",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "text");

            migrationBuilder.CreateIndex(
                name: "IX_Stores_BrandId",
                table: "Stores",
                column: "BrandId");

            migrationBuilder.CreateIndex(
                name: "IX_Stores_StoreCode",
                table: "Stores",
                column: "StoreCode",
                unique: true,
                filter: "\"StoreCode\" IS NOT NULL");
        }
    }
}
