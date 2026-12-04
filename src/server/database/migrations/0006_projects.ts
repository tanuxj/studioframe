import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

// Frozen snapshots; changing them later needs a new migration (tests/integration/projects.test.ts checks drift).
const TYPES = [
  "feature_film", "short_film", "documentary", "episodic_series", "commercial", "music_video", "branded_content",
  "corporate_explainer", "youtube_long_form", "influencer_campaign", "short_form_social", "event_capture", "other",
];
const STATUSES = ["development", "pre_production", "production", "post_production", "wrapped", "on_hold"];
const list = (a: string[]) => a.map((x) => `'${x}'`).join(",");

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };

  await queryInterface.createTable("projects", {
    id,
    organization_id: { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    type: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "development" },
    logline: { type: DataTypes.TEXT, allowNull: true },
    synopsis: { type: DataTypes.TEXT, allowNull: true },
    genre: { type: DataTypes.TEXT, allowNull: true },
    format: { type: DataTypes.TEXT, allowNull: true },
    production_company: { type: DataTypes.TEXT, allowNull: true },
    client_brand: { type: DataTypes.TEXT, allowNull: true },
    platform: { type: DataTypes.TEXT, allowNull: true },
    start_date: { type: DataTypes.DATEONLY, allowNull: true },
    end_date: { type: DataTypes.DATEONLY, allowNull: true },
    cover_asset_id: { type: DataTypes.UUID, allowNull: true, references: { model: "media_assets", key: "id" }, onDelete: "SET NULL" },
    archived_at: { type: DataTypes.DATE, allowNull: true },
    created_by: { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" },
    created_at: now,
    updated_at: now,
  });
  await sequelize.query(`ALTER TABLE projects ADD CONSTRAINT projects_type_check CHECK (type IN (${list(TYPES)}))`);
  await sequelize.query(`ALTER TABLE projects ADD CONSTRAINT projects_status_check CHECK (status IN (${list(STATUSES)}))`);
  await sequelize.query("ALTER TABLE projects ADD CONSTRAINT projects_dates_check CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date)");
  await queryInterface.addIndex("projects", ["organization_id", "archived_at", "updated_at"]);
  await queryInterface.addIndex("audit_events", ["target_type", "target_id", "created_at"], { name: "audit_events_target_idx" });
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.removeIndex("audit_events", "audit_events_target_idx");
  await queryInterface.dropTable("projects");
}
