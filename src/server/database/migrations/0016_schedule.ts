import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("schedules", {
    id,
    organization_id: org,
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    // The screenplay whose scenes are scheduled. Null only if that script was deleted.
    script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await queryInterface.addIndex("schedules", ["organization_id", "project_id"]);

  await queryInterface.createTable("schedule_days", {
    id,
    organization_id: org,
    schedule_id: { type: DataTypes.UUID, allowNull: false, references: { model: "schedules", key: "id" }, onDelete: "CASCADE" },
    position: { type: DataTypes.INTEGER, allowNull: false },
    day_date: { type: DataTypes.DATEONLY, allowNull: true },
    kind: { type: DataTypes.TEXT, allowNull: false, defaultValue: "shoot" },
    title: { type: DataTypes.TEXT, allowNull: true },
    call_time: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE schedule_days ADD CONSTRAINT schedule_days_kind_check CHECK (kind IN ('shoot','prep','rehearsal','tech_scout','meeting','holiday','event'))");
  await sequelize.query("ALTER TABLE schedule_days ADD CONSTRAINT schedule_days_call_check CHECK (call_time IS NULL OR call_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')");
  await queryInterface.addIndex("schedule_days", ["schedule_id", "position"]);
  await queryInterface.addIndex("schedule_days", ["organization_id", "schedule_id"]);

  await queryInterface.createTable("schedule_strips", {
    id,
    organization_id: org,
    schedule_id: { type: DataTypes.UUID, allowNull: false, references: { model: "schedules", key: "id" }, onDelete: "CASCADE" },
    day_id: { type: DataTypes.UUID, allowNull: false, references: { model: "schedule_days", key: "id" }, onDelete: "CASCADE" },
    position: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    scene_block_id: { type: DataTypes.TEXT, allowNull: true },
    label: { type: DataTypes.TEXT, allowNull: true },
    minutes: { type: DataTypes.INTEGER, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE schedule_strips ADD CONSTRAINT schedule_strips_kind_check CHECK (kind IN ('scene','meal','move','note'))");
  await sequelize.query("ALTER TABLE schedule_strips ADD CONSTRAINT schedule_strips_scene_check CHECK (kind <> 'scene' OR scene_block_id IS NOT NULL)");
  await sequelize.query("ALTER TABLE schedule_strips ADD CONSTRAINT schedule_strips_minutes_check CHECK (minutes IS NULL OR (minutes >= 0 AND minutes <= 1440))");
  // A scene is scheduled once per schedule.
  await sequelize.query("CREATE UNIQUE INDEX schedule_strips_scene_unique ON schedule_strips (schedule_id, scene_block_id) WHERE kind = 'scene'");
  await queryInterface.addIndex("schedule_strips", ["day_id", "position"]);
  await queryInterface.addIndex("schedule_strips", ["organization_id", "schedule_id"]);

  // Dates a cast member (a breakdown element) cannot work.
  await queryInterface.createTable("schedule_unavailability", {
    id,
    organization_id: org,
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    element_id: { type: DataTypes.UUID, allowNull: false, references: { model: "breakdown_elements", key: "id" }, onDelete: "CASCADE" },
    date_from: { type: DataTypes.DATEONLY, allowNull: false },
    date_to: { type: DataTypes.DATEONLY, allowNull: false },
    note: { type: DataTypes.TEXT, allowNull: true },
    created_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE schedule_unavailability ADD CONSTRAINT schedule_unavailability_range_check CHECK (date_to >= date_from)");
  await queryInterface.addIndex("schedule_unavailability", ["organization_id", "project_id"]);
  await queryInterface.addIndex("schedule_unavailability", ["element_id"]);

  await queryInterface.createTable("schedule_versions", {
    id,
    organization_id: org,
    schedule_id: { type: DataTypes.UUID, allowNull: false, references: { model: "schedules", key: "id" }, onDelete: "CASCADE" },
    label: { type: DataTypes.TEXT, allowNull: false },
    snapshot: { type: DataTypes.JSONB, allowNull: false },
    created_by: user,
    created_at: now,
  });
  await queryInterface.addIndex("schedule_versions", ["organization_id", "schedule_id", "created_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("schedule_versions");
  await queryInterface.dropTable("schedule_unavailability");
  await queryInterface.dropTable("schedule_strips");
  await queryInterface.dropTable("schedule_days");
  await queryInterface.dropTable("schedules");
}
