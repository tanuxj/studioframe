import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const project = { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" };
  const user = (allowNull = true) => ({ type: DataTypes.UUID, allowNull, references: { model: "users", key: "id" }, onDelete: allowNull ? "SET NULL" : "CASCADE" });

  // Comments on a script, anchored to a scene block, AV row or short-form beat. A reply points at its thread's first comment.
  await queryInterface.createTable("comments", {
    id,
    organization_id: org,
    project_id: project,
    script_id: { type: DataTypes.UUID, allowNull: false, references: { model: "scripts", key: "id" }, onDelete: "CASCADE" },
    anchor_id: { type: DataTypes.TEXT, allowNull: true },
    group_id: { type: DataTypes.TEXT, allowNull: true },
    excerpt: { type: DataTypes.TEXT, allowNull: true },
    parent_id: { type: DataTypes.UUID, allowNull: true, references: { model: "comments", key: "id" }, onDelete: "CASCADE" },
    body: { type: DataTypes.TEXT, allowNull: false },
    mentions: { type: DataTypes.JSONB, allowNull: false, defaultValue: sequelize.literal("'[]'::jsonb") },
    resolved_at: { type: DataTypes.DATE, allowNull: true },
    resolved_by: user(),
    edited_at: { type: DataTypes.DATE, allowNull: true },
    created_by: user(),
    created_at: now,
    updated_at: now,
  });
  await queryInterface.addIndex("comments", ["organization_id", "script_id", "created_at"]);
  await queryInterface.addIndex("comments", ["parent_id"]);

  // Work for the team. Linked to a script location when it was made from one; the link survives the script (the excerpt stays).
  await queryInterface.createTable("tasks", {
    id,
    organization_id: org,
    project_id: project,
    script_id: { type: DataTypes.UUID, allowNull: true, references: { model: "scripts", key: "id" }, onDelete: "SET NULL" },
    anchor_id: { type: DataTypes.TEXT, allowNull: true },
    group_id: { type: DataTypes.TEXT, allowNull: true },
    excerpt: { type: DataTypes.TEXT, allowNull: true },
    title: { type: DataTypes.TEXT, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "todo" },
    priority: { type: DataTypes.TEXT, allowNull: false, defaultValue: "normal" },
    department: { type: DataTypes.TEXT, allowNull: true },
    due_date: { type: DataTypes.DATEONLY, allowNull: true },
    completed_at: { type: DataTypes.DATE, allowNull: true },
    completed_by: user(),
    created_by: user(),
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE tasks ADD CONSTRAINT tasks_status_check CHECK (status IN ('todo','in_progress','done'))");
  await sequelize.query("ALTER TABLE tasks ADD CONSTRAINT tasks_priority_check CHECK (priority IN ('low','normal','high','urgent'))");
  await queryInterface.addIndex("tasks", ["organization_id", "project_id", "status"]);
  await queryInterface.addIndex("tasks", ["organization_id", "script_id"]);

  await queryInterface.createTable("task_assignees", {
    task_id: { type: DataTypes.UUID, allowNull: false, primaryKey: true, references: { model: "tasks", key: "id" }, onDelete: "CASCADE" },
    user_id: { ...user(false), primaryKey: true },
    organization_id: org,
    assigned_by: user(),
    created_at: now,
  });
  await queryInterface.addIndex("task_assignees", ["organization_id", "user_id"]);

  // In-app notifications. A row is only ever read by its recipient.
  await queryInterface.createTable("notifications", {
    id,
    organization_id: org,
    user_id: user(false),
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: true },
    link: { type: DataTypes.TEXT, allowNull: true },
    actor_id: user(),
    read_at: { type: DataTypes.DATE, allowNull: true },
    created_at: now,
  });
  await queryInterface.addIndex("notifications", ["user_id", "organization_id", "read_at", "created_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("notifications");
  await queryInterface.dropTable("task_assignees");
  await queryInterface.dropTable("tasks");
  await queryInterface.dropTable("comments");
}
