import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("floor_plans", {
    id,
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    // Optional link to a screenplay scene (the scene heading's stable block id).
    scene_script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    scene_block_id: { type: DataTypes.TEXT, allowNull: true },
    doc: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await queryInterface.addIndex("floor_plans", ["organization_id", "project_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("floor_plans");
}
