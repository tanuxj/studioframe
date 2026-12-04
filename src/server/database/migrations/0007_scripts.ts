import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("scripts", {
    id,
    organization_id: org,
    project_id: { type: DataTypes.UUID, allowNull: false, references: { model: "projects", key: "id" }, onDelete: "CASCADE" },
    kind: { type: DataTypes.TEXT, allowNull: false },
    title: { type: DataTypes.TEXT, allowNull: false },
    content: { type: DataTypes.JSONB, allowNull: false },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    locked_at: { type: DataTypes.DATE, allowNull: true },
    locked_by: user,
    created_by: user,
    updated_by: user,
    created_at: now,
    updated_at: now,
  });
  await sequelize.query("ALTER TABLE scripts ADD CONSTRAINT scripts_kind_check CHECK (kind IN ('screenplay','av','short_form'))");
  await queryInterface.addIndex("scripts", ["organization_id", "project_id", "kind"]);

  await queryInterface.createTable("script_revisions", {
    id,
    organization_id: org,
    script_id: { type: DataTypes.UUID, allowNull: false, references: { model: "scripts", key: "id" }, onDelete: "CASCADE" },
    version: { type: DataTypes.INTEGER, allowNull: false },
    kind: { type: DataTypes.TEXT, allowNull: false },
    label: { type: DataTypes.TEXT, allowNull: true },
    title: { type: DataTypes.TEXT, allowNull: false },
    content: { type: DataTypes.JSONB, allowNull: false },
    saved_by: user,
    created_at: now,
  });
  await sequelize.query("ALTER TABLE script_revisions ADD CONSTRAINT script_revisions_kind_check CHECK (kind IN ('initial','autosave','manual','conflict','restore','lock'))");
  await queryInterface.addIndex("script_revisions", ["script_id", "created_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("script_revisions");
  await queryInterface.dropTable("scripts");
}
