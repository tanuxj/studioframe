import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("moodboards", {
    id,
    organization_id: org,
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    title: { type: DataTypes.TEXT, allowNull: false },
    // 'project': every member who can view moodboards; 'selected': the creator, owners/admins and the listed members.
    visibility: { type: DataTypes.TEXT, allowNull: false, defaultValue: "project" },
    doc: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE moodboards ADD CONSTRAINT moodboards_visibility_check CHECK (visibility IN ('project','selected'))");
  await queryInterface.addIndex("moodboards", ["organization_id", "project_id"]);

  await queryInterface.createTable("moodboard_members", {
    id,
    organization_id: org,
    moodboard_id: { type: DataTypes.UUID, allowNull: false, references: { model: "moodboards", key: "id" }, onDelete: "CASCADE" },
    user_id: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "CASCADE" },
    created_at: now,
  });
  await queryInterface.addIndex("moodboard_members", ["moodboard_id", "user_id"], { unique: true });
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("moodboard_members");
  await queryInterface.dropTable("moodboards");
}
