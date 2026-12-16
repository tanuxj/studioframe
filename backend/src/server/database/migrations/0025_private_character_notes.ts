import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ sequelize, queryInterface }: MigrationContext) {
  await queryInterface.createTable("private_character_notes", {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: sequelize.literal("gen_random_uuid()"),
    },
    organization_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "organizations", key: "id" },
      onDelete: "CASCADE",
    },
    script_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "scripts", key: "id" },
      onDelete: "CASCADE",
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    character_id: { type: DataTypes.STRING(100), allowNull: false },
    notes: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    created_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.literal("now()"),
    },
    updated_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: sequelize.literal("now()"),
    },
  });
  await queryInterface.addIndex(
    "private_character_notes",
    ["user_id", "script_id", "character_id"],
    { unique: true },
  );
  await queryInterface.addIndex("private_character_notes", ["organization_id"]);
  await queryInterface.addIndex("private_character_notes", ["script_id"]);
}
export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("private_character_notes");
}
