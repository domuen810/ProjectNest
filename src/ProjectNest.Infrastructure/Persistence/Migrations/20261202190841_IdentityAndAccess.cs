using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace ProjectNest.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class IdentityAndAccess : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AspNetRoles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    NormalizedName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    ConcurrencyStamp = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetRoles", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUsers",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    NormalizedUserName = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    Email = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    NormalizedEmail = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: true),
                    EmailConfirmed = table.Column<bool>(type: "boolean", nullable: false),
                    PasswordHash = table.Column<string>(type: "text", nullable: true),
                    SecurityStamp = table.Column<string>(type: "text", nullable: true),
                    ConcurrencyStamp = table.Column<string>(type: "text", nullable: true),
                    PhoneNumber = table.Column<string>(type: "text", nullable: true),
                    PhoneNumberConfirmed = table.Column<bool>(type: "boolean", nullable: false),
                    TwoFactorEnabled = table.Column<bool>(type: "boolean", nullable: false),
                    LockoutEnd = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LockoutEnabled = table.Column<bool>(type: "boolean", nullable: false),
                    AccessFailedCount = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUsers", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetUsers_Users_Id",
                        column: x => x.Id,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "AspNetRoleClaims",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    RoleId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClaimType = table.Column<string>(type: "text", nullable: true),
                    ClaimValue = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetRoleClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetRoleClaims_AspNetRoles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "AspNetRoles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserClaims",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ClaimType = table.Column<string>(type: "text", nullable: true),
                    ClaimValue = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserClaims", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AspNetUserClaims_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserLogins",
                columns: table => new
                {
                    LoginProvider = table.Column<string>(type: "text", nullable: false),
                    ProviderKey = table.Column<string>(type: "text", nullable: false),
                    ProviderDisplayName = table.Column<string>(type: "text", nullable: true),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserLogins", x => new { x.LoginProvider, x.ProviderKey });
                    table.ForeignKey(
                        name: "FK_AspNetUserLogins_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserRoles",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    RoleId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserRoles", x => new { x.UserId, x.RoleId });
                    table.ForeignKey(
                        name: "FK_AspNetUserRoles_AspNetRoles_RoleId",
                        column: x => x.RoleId,
                        principalTable: "AspNetRoles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_AspNetUserRoles_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "AspNetUserTokens",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    LoginProvider = table.Column<string>(type: "text", nullable: false),
                    Name = table.Column<string>(type: "text", nullable: false),
                    Value = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AspNetUserTokens", x => new { x.UserId, x.LoginProvider, x.Name });
                    table.ForeignKey(
                        name: "FK_AspNetUserTokens_AspNetUsers_UserId",
                        column: x => x.UserId,
                        principalTable: "AspNetUsers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.InsertData(
                table: "AspNetRoles",
                columns: new[] { "Id", "ConcurrencyStamp", "Name", "NormalizedName" },
                values: new object[,]
                {
                    { new Guid("a1000000-0000-4000-8000-000000000001"), "a1000000-0000-4000-8000-000000000001", "ADMIN", "ADMIN" },
                    { new Guid("a1000000-0000-4000-8000-000000000002"), "a1000000-0000-4000-8000-000000000002", "MANAGER", "MANAGER" },
                    { new Guid("a1000000-0000-4000-8000-000000000003"), "a1000000-0000-4000-8000-000000000003", "STAFF", "STAFF" }
                });

            migrationBuilder.Sql(
                """
                LOCK TABLE "JobPositions", "SystemRoles" IN SHARE ROW EXCLUSIVE MODE;
                """);

            migrationBuilder.Sql(
                """
                DO $$
                DECLARE
                    duplicate_code text;
                    seed_code text;
                    conflicting_code text;
                BEGIN
                    SELECT "Code"
                    INTO duplicate_code
                    FROM "JobPositions"
                    GROUP BY "Code"
                    HAVING COUNT(*) > 1
                    ORDER BY "Code"
                    LIMIT 1;

                    IF duplicate_code IS NOT NULL THEN
                        RAISE EXCEPTION
                            'Cannot apply IdentityAndAccess: JobPositions contains duplicate Code "%". Resolve duplicate rows and their user assignments before retrying.',
                            duplicate_code;
                    END IF;

                    SELECT seeds."Code", existing."Code"
                    INTO seed_code, conflicting_code
                    FROM (VALUES
                        ('a2000000-0000-4000-8000-000000000001'::uuid, 'DESIGN_MANAGER'),
                        ('a2000000-0000-4000-8000-000000000002'::uuid, 'DESIGNER'),
                        ('a2000000-0000-4000-8000-000000000003'::uuid, 'ENGINEER_MANAGER'),
                        ('a2000000-0000-4000-8000-000000000004'::uuid, 'ENGINEER'),
                        ('a2000000-0000-4000-8000-000000000005'::uuid, 'QC_INSPECTOR')
                    ) AS seeds("Id", "Code")
                    INNER JOIN "JobPositions" AS existing ON existing."Id" = seeds."Id"
                    WHERE existing."Code" <> seeds."Code"
                        AND NOT EXISTS (
                            SELECT 1
                            FROM "JobPositions" AS existing_code
                            WHERE existing_code."Code" = seeds."Code")
                    LIMIT 1;

                    IF seed_code IS NOT NULL THEN
                        RAISE EXCEPTION
                            'Cannot apply IdentityAndAccess: fixed JobPosition ID for Code "%" is already used by Code "%". Resolve the ID conflict before retrying.',
                            seed_code,
                            conflicting_code;
                    END IF;

                    SELECT "Code"
                    INTO duplicate_code
                    FROM "SystemRoles"
                    GROUP BY "Code"
                    HAVING COUNT(*) > 1
                    ORDER BY "Code"
                    LIMIT 1;

                    IF duplicate_code IS NOT NULL THEN
                        RAISE EXCEPTION
                            'Cannot apply IdentityAndAccess: SystemRoles contains duplicate Code "%". Resolve duplicate rows and their user assignments before retrying.',
                            duplicate_code;
                    END IF;

                    SELECT seeds."Code", existing."Code"
                    INTO seed_code, conflicting_code
                    FROM (VALUES
                        ('a1000000-0000-4000-8000-000000000001'::uuid, 'ADMIN'),
                        ('a1000000-0000-4000-8000-000000000002'::uuid, 'MANAGER'),
                        ('a1000000-0000-4000-8000-000000000003'::uuid, 'STAFF')
                    ) AS seeds("Id", "Code")
                    INNER JOIN "SystemRoles" AS existing ON existing."Id" = seeds."Id"
                    WHERE existing."Code" <> seeds."Code"
                        AND NOT EXISTS (
                            SELECT 1
                            FROM "SystemRoles" AS existing_code
                            WHERE existing_code."Code" = seeds."Code")
                    LIMIT 1;

                    IF seed_code IS NOT NULL THEN
                        RAISE EXCEPTION
                            'Cannot apply IdentityAndAccess: fixed SystemRole ID for Code "%" is already used by Code "%". Resolve the ID conflict before retrying.',
                            seed_code,
                            conflicting_code;
                    END IF;
                END;
                $$;
                """);

            migrationBuilder.Sql(
                """
                INSERT INTO "JobPositions" ("Id", "Code", "Name")
                SELECT seed."Id", seed."Code", seed."Name"
                FROM (VALUES
                    ('a2000000-0000-4000-8000-000000000001'::uuid, 'DESIGN_MANAGER', 'Design Manager'),
                    ('a2000000-0000-4000-8000-000000000002'::uuid, 'DESIGNER', 'Designer'),
                    ('a2000000-0000-4000-8000-000000000003'::uuid, 'ENGINEER_MANAGER', 'Engineer Manager'),
                    ('a2000000-0000-4000-8000-000000000004'::uuid, 'ENGINEER', 'Engineer'),
                    ('a2000000-0000-4000-8000-000000000005'::uuid, 'QC_INSPECTOR', 'QC Inspector')
                ) AS seed("Id", "Code", "Name")
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM "JobPositions" AS existing
                    WHERE existing."Code" = seed."Code");
                """);

            migrationBuilder.Sql(
                """
                INSERT INTO "SystemRoles" ("Id", "Code", "Name")
                SELECT seed."Id", seed."Code", seed."Name"
                FROM (VALUES
                    ('a1000000-0000-4000-8000-000000000001'::uuid, 'ADMIN', 'Administrator'),
                    ('a1000000-0000-4000-8000-000000000002'::uuid, 'MANAGER', 'Manager'),
                    ('a1000000-0000-4000-8000-000000000003'::uuid, 'STAFF', 'Staff')
                ) AS seed("Id", "Code", "Name")
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM "SystemRoles" AS existing
                    WHERE existing."Code" = seed."Code");
                """);

            migrationBuilder.CreateIndex(
                name: "IX_SystemRoles_Code",
                table: "SystemRoles",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_JobPositions_Code",
                table: "JobPositions",
                column: "Code",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AspNetRoleClaims_RoleId",
                table: "AspNetRoleClaims",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "RoleNameIndex",
                table: "AspNetRoles",
                column: "NormalizedName",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserClaims_UserId",
                table: "AspNetUserClaims",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserLogins_UserId",
                table: "AspNetUserLogins",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_AspNetUserRoles_RoleId",
                table: "AspNetUserRoles",
                column: "RoleId");

            migrationBuilder.CreateIndex(
                name: "EmailIndex",
                table: "AspNetUsers",
                column: "NormalizedEmail",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "UserNameIndex",
                table: "AspNetUsers",
                column: "NormalizedUserName",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AspNetRoleClaims");

            migrationBuilder.DropTable(
                name: "AspNetUserClaims");

            migrationBuilder.DropTable(
                name: "AspNetUserLogins");

            migrationBuilder.DropTable(
                name: "AspNetUserRoles");

            migrationBuilder.DropTable(
                name: "AspNetUserTokens");

            migrationBuilder.DropTable(
                name: "AspNetRoles");

            migrationBuilder.DropTable(
                name: "AspNetUsers");

            migrationBuilder.DropIndex(
                name: "IX_SystemRoles_Code",
                table: "SystemRoles");

            migrationBuilder.DropIndex(
                name: "IX_JobPositions_Code",
                table: "JobPositions");

            // Catalog rows are retained because this migration may have reused pre-existing records.
        }
    }
}
