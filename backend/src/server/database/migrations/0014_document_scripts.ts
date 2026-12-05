import type { MigrationContext } from "../migrator";

/** Development documents (logline, treatment, pitch...) live in the same versioned store as scripts, as kind "document". */
export async function up({ sequelize }: MigrationContext) {
  await sequelize.query("ALTER TABLE scripts DROP CONSTRAINT scripts_kind_check");
  await sequelize.query("ALTER TABLE scripts ADD CONSTRAINT scripts_kind_check CHECK (kind IN ('screenplay','av','short_form','document'))");
}

export async function down({ sequelize }: MigrationContext) {
  // Documents cannot exist under the older constraint, so they go (their revisions and comments cascade).
  await sequelize.query("DELETE FROM scripts WHERE kind = 'document'");
  await sequelize.query("ALTER TABLE scripts DROP CONSTRAINT scripts_kind_check");
  await sequelize.query("ALTER TABLE scripts ADD CONSTRAINT scripts_kind_check CHECK (kind IN ('screenplay','av','short_form'))");
}
