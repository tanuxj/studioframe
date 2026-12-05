import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  const id = { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") };
  const now = { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") };
  const org = { type: DataTypes.UUID, allowNull: false, references: { model: "organizations", key: "id" }, onDelete: "CASCADE" };
  const user = { type: DataTypes.UUID, allowNull: true, references: { model: "users", key: "id" }, onDelete: "SET NULL" };

  await queryInterface.createTable("upload_intents", {
    id,
    organization_id: org,
    user_id: user,
    purpose: { type: DataTypes.TEXT, allowNull: false },
    object_key: { type: DataTypes.TEXT, allowNull: false, unique: true },
    file_name: { type: DataTypes.TEXT, allowNull: false },
    content_type: { type: DataTypes.TEXT, allowNull: false },
    size_bytes: { type: DataTypes.BIGINT, allowNull: false },
    status: { type: DataTypes.TEXT, allowNull: false, defaultValue: "pending" },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    created_at: now,
  });
  await sequelize.query("ALTER TABLE upload_intents ADD CONSTRAINT upload_intents_status_check CHECK (status IN ('pending','completed','expired'))");
  await queryInterface.addIndex("upload_intents", ["status", "expires_at"]);
  await queryInterface.addIndex("upload_intents", ["organization_id"]);

  await queryInterface.createTable("media_assets", {
    id,
    organization_id: org,
    uploaded_by: user,
    purpose: { type: DataTypes.TEXT, allowNull: false },
    object_key: { type: DataTypes.TEXT, allowNull: false, unique: true },
    file_name: { type: DataTypes.TEXT, allowNull: false },
    content_type: { type: DataTypes.TEXT, allowNull: false },
    size_bytes: { type: DataTypes.BIGINT, allowNull: false },
    created_at: now,
    deleted_at: { type: DataTypes.DATE, allowNull: true },
  });
  await queryInterface.addIndex("media_assets", ["organization_id", "created_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("media_assets");
  await queryInterface.dropTable("upload_intents");
}
