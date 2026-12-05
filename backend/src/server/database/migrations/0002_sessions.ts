import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

// Only a hash of the session token is stored, so a database leak cannot be replayed as a login.
export async function up({ queryInterface, sequelize }: MigrationContext) {
  await queryInterface.createTable("sessions", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: "users", key: "id" },
      onDelete: "CASCADE",
    },
    token_hash: { type: DataTypes.TEXT, allowNull: false, unique: true },
    user_agent: { type: DataTypes.TEXT, allowNull: true },
    ip: { type: DataTypes.TEXT, allowNull: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    last_seen_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
    revoked_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
    updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
  });
  await queryInterface.addIndex("sessions", ["user_id"]);
  await queryInterface.addIndex("sessions", ["expires_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("sessions");
}
