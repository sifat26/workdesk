using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace WorkDesk.Data.Migrations
{
    /// <inheritdoc />
    public partial class Phase16ManagedShares : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "shares");

            migrationBuilder.CreateTable(
                name: "shared_documents",
                schema: "shares",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    slug = table.Column<string>(type: "character varying(12)", maxLength: 12, nullable: false),
                    owner_user_id = table.Column<Guid>(type: "uuid", nullable: false),
                    ciphertext = table.Column<string>(type: "character varying(1048576)", maxLength: 1048576, nullable: false),
                    iv = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    algorithm = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false, defaultValue: "AES-256-GCM"),
                    has_passcode = table.Column<bool>(type: "boolean", nullable: false),
                    label = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false, defaultValue: "Encrypted document"),
                    expires_at = table.Column<DateTimeOffset>(type: "timestamptz", nullable: true),
                    created_at = table.Column<DateTimeOffset>(type: "timestamptz", nullable: false, defaultValueSql: "now()"),
                    updated_at = table.Column<DateTimeOffset>(type: "timestamptz", nullable: false, defaultValueSql: "now()"),
                    is_revoked = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_shared_documents", x => x.id);
                    table.ForeignKey(
                        name: "shared_documents_owner_user_id_fkey",
                        column: x => x.owner_user_id,
                        principalSchema: "identity",
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "shared_documents_owner_user_id_idx",
                schema: "shares",
                table: "shared_documents",
                column: "owner_user_id");

            migrationBuilder.CreateIndex(
                name: "shared_documents_slug_idx",
                schema: "shares",
                table: "shared_documents",
                column: "slug",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "shared_documents",
                schema: "shares");
        }
    }
}
