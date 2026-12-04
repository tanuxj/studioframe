import { DataTypes } from "sequelize";
import type { MigrationContext } from "../migrator";

export async function up({ queryInterface, sequelize }: MigrationContext) {
  // One table for the two single-use email tokens (verify email, reset password).
  // Only a hash of the token is stored; the raw token exists only in the email link.
  await queryInterface.createTable("auth_tokens", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") },
    user_id: { type: DataTypes.UUID, allowNull: false, references: { model: "users", key: "id" }, onDelete: "CASCADE" },
    purpose: { type: DataTypes.TEXT, allowNull: false },
    token_hash: { type: DataTypes.TEXT, allowNull: false, unique: true },
    expires_at: { type: DataTypes.DATE, allowNull: false },
    used_at: { type: DataTypes.DATE, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
  });
  await sequelize.query("ALTER TABLE auth_tokens ADD CONSTRAINT auth_tokens_purpose_check CHECK (purpose IN ('verify_email','reset_password'))");
  await queryInterface.addIndex("auth_tokens", ["user_id", "purpose"]);

  // Failed sign-in attempts, used to throttle guessing. Pruned by age.
  await queryInterface.createTable("login_attempts", {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: sequelize.literal("gen_random_uuid()") },
    email: { type: "CITEXT", allowNull: false },
    ip: { type: DataTypes.TEXT, allowNull: true },
    created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: sequelize.literal("now()") },
  });
  await queryInterface.addIndex("login_attempts", ["email", "created_at"]);
  await queryInterface.addIndex("login_attempts", ["ip", "created_at"]);
}

export async function down({ queryInterface }: MigrationContext) {
  await queryInterface.dropTable("login_attempts");
  await queryInterface.dropTable("auth_tokens");
}
