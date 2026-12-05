import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("shot_lists", {
    id,
    organization_id: org,
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await queryInterface.addIndex("shot_lists", ["organization_id", "project_id"]);

  await queryInterface.createTable("shots", {
    id,
    organization_id: org,
    shot_list_id: { type: DataTypes.UUID, allowNull: false, references: { model: "shot_lists", key: "id" }, onDelete: "CASCADE" },
    // The shot number shown to people is the position, so reordering renumbers.
    position: { type: DataTypes.INTEGER, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    shot_size: { type: DataTypes.TEXT, allowNull: true },
    camera_angle: { type: DataTypes.TEXT, allowNull: true },
    camera_movement: { type: DataTypes.TEXT, allowNull: true },
    lens: { type: DataTypes.TEXT, allowNull: true },
    camera_setup: { type: DataTypes.TEXT, allowNull: true },
    framing: { type: DataTypes.TEXT, allowNull: true },
    duration_seconds: { type: DataTypes.INTEGER, allowNull: true },
    equipment: { type: DataTypes.TEXT, allowNull: true },
    lighting_notes: { type: DataTypes.TEXT, allowNull: true },
    audio_notes: { type: DataTypes.TEXT, allowNull: true },
    department_notes: { type: DataTypes.TEXT, allowNull: true },
    priority: { type: DataTypes.TEXT, allowNull: false, defaultValue: "normal" },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "planned" },
    // A plain day number until the scheduling phase brings real shooting days.
    shooting_day: { type: DataTypes.INTEGER, allowNull: true },
    scene_script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    scene_block_id: { type: DataTypes.TEXT, allowNull: true },
    frame_id: { type: DataTypes.UUID, allowNull: true, references: { model: "storyboard_frames", key: "id" }, onDelete: "SET NULL" },
    floor_plan_id: { type: DataTypes.UUID, allowNull: true, references: { model: "floor_plans", key: "id" }, onDelete: "SET NULL" },
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE shots ADD CONSTRAINT shots_priority_check CHECK (priority IN ('must','normal','nice'))");
  await sequelize.query("ALTER TABLE shots ADD CONSTRAINT shots_status_check CHECK (status IN ('planned','ready','shot','dropped'))");
  await sequelize.query("ALTER TABLE shots ADD CONSTRAINT shots_duration_check CHECK (duration_seconds IS NULL OR (duration_seconds >= 0 AND duration_seconds <= 3600))");
  await sequelize.query("ALTER TABLE shots ADD CONSTRAINT shots_day_check CHECK (shooting_day IS NULL OR (shooting_day >= 1 AND shooting_day <= 999))");
  await queryInterface.addIndex("shots", ["shot_list_id", "position"]);
  await queryInterface.addIndex("shots", ["organization_id", "shot_list_id"]);
  await queryInterface.addIndex("shots", ["frame_id"]);
  await queryInterface.addIndex("shots", ["floor_plan_id"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("shots");
  await queryInterface.dropTable("shot_lists");
}
