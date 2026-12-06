import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

/** A writer's own notes about a character (who they are, how they speak), kept per project and found by the name on their cue. */
export async function up({ sequelize, queryInterface }: MigrationContext) {
  await queryInterface.createTable("character_notes", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") },
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    name: { type: DataTypes.TEXT, allowNull: false },
    notes: { type: DataTypes.TEXT, allowNull: false },
    updated_by: { type: DataTypes.UUID, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
  });
  await sequelize.query("ALTER TABLE character_notes ADD CONSTRAINT character_notes_name_check CHECK (char_length(name) BETWEEN 1 AND 60)");
  await sequelize.query("ALTER TABLE character_notes ADD CONSTRAINT character_notes_notes_check CHECK (char_length(notes) BETWEEN 1 AND 4000)");
  await queryInterface.addIndex("character_notes", ["project_id", "name"], { unique: true });
  await queryInterface.addIndex("character_notes", ["organization_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("character_notes");
}
