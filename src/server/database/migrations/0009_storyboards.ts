import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("storyboards", {
    id,
    organization_id: org,
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    aspect: { type: DataTypes.TEXT, allowNull: false },
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE storyboards ADD CONSTRAINT storyboards_aspect_check CHECK (aspect IN ('16:9','2.39:1','1.85:1','4:3','1:1','4:5','9:16'))");
  await queryInterface.addIndex("storyboards", ["organization_id", "project_id"]);

  await queryInterface.createTable("storyboard_sequences", {
    id,
    organization_id: org,
    storyboard_id: { type: DataTypes.UUID, allowNull: false, references: { model: "storyboards", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    position: { type: DataTypes.INTEGER, allowNull: false },
    // Optional link to a screenplay scene (the scene heading's stable block id).
    scene_script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    scene_block_id: { type: DataTypes.TEXT, allowNull: true },
    created_at: now,
    updated_at: now,
  });
  await queryInterface.addIndex("storyboard_sequences", ["storyboard_id", "position"]);

  await queryInterface.createTable("storyboard_frames", {
    id,
    organization_id: org,
    storyboard_id: { type: DataTypes.UUID, allowNull: false, references: { model: "storyboards", key: "id" }, onDelete: "CASCADE" },
    sequence_id: { type: DataTypes.UUID, allowNull: false, references: { model: "storyboard_sequences", key: "id" }, onDelete: "CASCADE" },
    position: { type: DataTypes.INTEGER, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    shot_note: { type: DataTypes.TEXT, allowNull: true },
    scene_script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    scene_block_id: { type: DataTypes.TEXT, allowNull: true },
    drawing: { type: DataTypes.JSONB, allowNull: false },
    // Bumped on every drawing save; a save carrying an older number is refused instead of overwriting newer work.
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await queryInterface.addIndex("storyboard_frames", ["storyboard_id", "sequence_id", "position"]);
  await queryInterface.addIndex("storyboard_frames", ["organization_id", "storyboard_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("storyboard_frames");
  await queryInterface.dropTable("storyboard_sequences");
  await queryInterface.dropTable("storyboards");
}
