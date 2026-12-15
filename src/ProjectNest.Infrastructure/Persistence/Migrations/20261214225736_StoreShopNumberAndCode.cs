using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class StoreShopNumberAndCode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "UnitNumber",
                table: "Stores",
                newName: "ShopNumber");

            migrationBuilder.Sql("""
                CREATE SEQUENCE "StoreCodeSequence" AS bigint START WITH 1;
                LOCK TABLE "Stores" IN SHARE ROW EXCLUSIVE MODE;
                DO $$
                DECLARE
                    highest numeric;
                    next_number bigint;
                    next_code text;
                    store_id uuid;
                BEGIN
                    SELECT COALESCE(MAX(SUBSTRING("StoreCode" FROM 4)::numeric), 0)
                    INTO highest
                    FROM "Stores"
                    WHERE "StoreCode" ~ '^ST-[0-9]{6,19}$';

                    IF highest >= 9223372036854775807 THEN
                        RAISE EXCEPTION 'Store Code sequence is exhausted';
                    END IF;
                    IF highest > 0 THEN
                        PERFORM setval('"StoreCodeSequence"', highest::bigint, true);
                    END IF;

                    FOR store_id IN
                        SELECT "Id" FROM "Stores"
                        WHERE "StoreCode" IS NULL OR btrim("StoreCode") = ''
                        ORDER BY "CreatedAt", "Id"
                    LOOP
                        next_number := nextval('"StoreCodeSequence"');
                        next_code := 'ST-' || CASE WHEN next_number < 1000000
                            THEN lpad(next_number::text, 6, '0')
                            ELSE next_number::text END;
                        UPDATE "Stores" SET "StoreCode" = next_code WHERE "Id" = store_id;
                    END LOOP;
                END $$;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Generated codes remain attached to their Stores on rollback.
            migrationBuilder.Sql("""DROP SEQUENCE "StoreCodeSequence";""");
            migrationBuilder.RenameColumn(
                name: "ShopNumber",
                table: "Stores",
                newName: "UnitNumber");
        }
    }
}
