import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

// Frozen copies: migrations never import app code.
const CATEGORIES = ["cast", "background", "props", "set_dressing", "location", "costume", "hair_makeup", "vehicle", "animal", "stunt", "special_effect", "visual_effect", "sound", "camera", "lighting", "note", "other"];

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const project = { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" };
  const script = { type: DataTypes.UUID, allowNull: false, references: { model: "scripts", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  // A production element (a prop, a cast member, a location...) is one record per project, reused across scenes.
  await queryInterface.createTable("breakdown_elements", {
    id,
    organization_id: org,
    project_id: project,
    category: { type: DataTypes.TEXT, allowNull: false },
    name: { type: DataTypes.TEXT, allowNull: false },
    name_key: { type: DataTypes.TEXT, allowNull: false },
    department: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "needed" },
    notes: { type: DataTypes.TEXT, allowNull: true },
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query(`ALTER TABLE breakdown_elements ADD CONSTRAINT breakdown_elements_category_check CHECK (category IN (${CATEGORIES.map((c) => `'${c}'`).join(",")}))`);
  await sequelize.query("ALTER TABLE breakdown_elements ADD CONSTRAINT breakdown_elements_status_check CHECK (status IN ('needed','sourced','confirmed'))");
  await queryInterface.addIndex("breakdown_elements", ["project_id", "category", "name_key"], { unique: true, name: "breakdown_elements_identity" });
  await queryInterface.addIndex("breakdown_elements", ["organization_id", "project_id"]);

  // Where an element appears: one row per (screenplay scene, element). Scenes are identified by the stable id of the
  // scene-heading block, so edits to the script never detach the breakdown; the heading text is kept to spot changes.
  await queryInterface.createTable("breakdown_items", {
    id,
    organization_id: org,
    project_id: project,
    script_id: script,
    scene_block_id: { type: DataTypes.TEXT, allowNull: false },
    scene_heading: { type: DataTypes.TEXT, allowNull: false },
    element_id: { type: DataTypes.UUID, allowNull: false, references: { model: "breakdown_elements", key: "id" }, onDelete: "CASCADE" },
    quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    notes: { type: DataTypes.TEXT, allowNull: true },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE breakdown_items ADD CONSTRAINT breakdown_items_quantity_check CHECK (quantity BETWEEN 1 AND 999)");
  await queryInterface.addIndex("breakdown_items", ["script_id", "scene_block_id", "element_id"], { unique: true, name: "breakdown_items_identity" });
  await queryInterface.addIndex("breakdown_items", ["organization_id", "project_id", "script_id"]);
  await queryInterface.addIndex("breakdown_items", ["element_id"]);

  await queryInterface.createTable("breakdown_scenes", {
    id,
    organization_id: org,
    project_id: project,
    script_id: script,
    scene_block_id: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "not_started" },
    notes: { type: DataTypes.TEXT, allowNull: true },
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE breakdown_scenes ADD CONSTRAINT breakdown_scenes_status_check CHECK (status IN ('not_started','in_progress','done'))");
  await queryInterface.addIndex("breakdown_scenes", ["script_id", "scene_block_id"], { unique: true, name: "breakdown_scenes_identity" });
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("breakdown_scenes");
  await queryInterface.dropTable("breakdown_items");
  await queryInterface.dropTable("breakdown_elements");
}
