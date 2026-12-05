import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  // gen_random_uuid() is built in from PostgreSQL 13; citext gives case-insensitive unique emails.
  await sequelize.query("CREATE EXTENSION IF NOT EXISTS citext");
  await queryInterface.createTable("users", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") },
    email: { type: "CITEXT", allowNull: false, unique: true },
    password_hash: { type: DataTypes.TEXT, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    email_verified_at: { type: DataTypes.DATE, allowNull: true },
    disabled_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
  });
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("users");
}
