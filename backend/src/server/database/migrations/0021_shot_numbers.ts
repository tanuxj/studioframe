import type { MigrationContext } from "../migrator";

/** A shot may carry its own number on the call sheet and in exports (12A, 14B). When empty the number is its position. */
export async function up({ sequelize }: MigrationContext) {
  await sequelize.query("ALTER TABLE shots ADD COLUMN IF NOT EXISTS shot_number text");
  await sequelize.query("ALTER TABLE shots ADD CONSTRAINT shots_shot_number_check CHECK (shot_number IS NULL OR (char_length(shot_number) BETWEEN 1 AND 12))");
}

export async function down({ sequelize }: MigrationContext) {
  await sequelize.query("ALTER TABLE shots DROP CONSTRAINT IF EXISTS shots_shot_number_check");
  await sequelize.query("ALTER TABLE shots DROP COLUMN IF EXISTS shot_number");
}
