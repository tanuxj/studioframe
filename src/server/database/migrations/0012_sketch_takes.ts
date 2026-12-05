import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };

  // One row per attempt to turn a spoken or typed description into a sketch for a storyboard frame.
  await queryInterface.createTable("sketch_takes", {
    id,
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    storyboard_id: { type: DataTypes.UUID, allowNull: false, references: { model: "storyboards", key: "id" }, onDelete: "CASCADE" },
    frame_id: { type: DataTypes.UUID, allowNull: false, references: { model: "storyboard_frames", key: "id" }, onDelete: "CASCADE" },
    scene_script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    scene_block_id: { type: DataTypes.TEXT, allowNull: true },
    parent_take_id: { type: DataTypes.UUID, allowNull: true, references: { model: "sketch_takes", key: "id" }, onDelete: "SET NULL" },
    source: { type: DataTypes.TEXT, allowNull: false },
    transcript: { type: DataTypes.TEXT, allowNull: false },
    refinement: { type: DataTypes.TEXT, allowNull: true },
    style: { type: DataTypes.TEXT, allowNull: false },
    prompt_summary: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "queued" },
    error: { type: DataTypes.TEXT, allowNull: true },
    provider: { type: DataTypes.TEXT, allowNull: true },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    image_asset_id: { type: DataTypes.UUID, allowNull: true, references: { model: "media_assets", key: "id" }, onDelete: "SET NULL" },
    audio_asset_id: { type: DataTypes.UUID, allowNull: true, references: { model: "media_assets", key: "id" }, onDelete: "SET NULL" },
    created_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" },
    started_at: { type: DataTypes.DATE, allowNull: true },
    finished_at: { type: DataTypes.DATE, allowNull: true },
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE sketch_takes ADD CONSTRAINT sketch_takes_source_check CHECK (source IN ('voice','text','mixed'))");
  await sequelize.query("ALTER TABLE sketch_takes ADD CONSTRAINT sketch_takes_status_check CHECK (status IN ('queued','generating','ready','failed','accepted','discarded'))");
  await queryInterface.addIndex("sketch_takes", ["organization_id", "frame_id", "created_at"]);
  await queryInterface.addIndex("sketch_takes", ["organization_id", "created_by", "created_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("sketch_takes");
}
