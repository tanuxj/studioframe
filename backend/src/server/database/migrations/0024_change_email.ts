import type { MigrationContext } from "../migrator";

/** Changing an email address: a link sent to the new address carries it as the token's payload. */
export async function up({ sequelize }: MigrationContext) {
  await sequelize.query("ALTER TABLE auth_tokens ADD COLUMN IF NOT EXISTS payload text");
  await sequelize.query("ALTER TABLE auth_tokens DROP CONSTRAINT IF EXISTS auth_tokens_purpose_check");
  await sequelize.query("ALTER TABLE auth_tokens ADD CONSTRAINT auth_tokens_purpose_check CHECK (purpose IN ('verify_email','reset_password','change_email'))");
}

export async function down({ sequelize }: MigrationContext) {
  await sequelize.query("DELETE FROM auth_tokens WHERE purpose = 'change_email'");
  await sequelize.query("ALTER TABLE auth_tokens DROP CONSTRAINT IF EXISTS auth_tokens_purpose_check");
  await sequelize.query("ALTER TABLE auth_tokens ADD CONSTRAINT auth_tokens_purpose_check CHECK (purpose IN ('verify_email','reset_password'))");
  await sequelize.query("ALTER TABLE auth_tokens DROP COLUMN IF EXISTS payload");
}
