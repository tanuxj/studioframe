import { createSequelize } from "../src/server/database/connection";
import { createMigrator } from "../src/server/database/migrator";

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgres://studioframe:studioframe@localhost:5433/studioframe_test";

// Runs once before all tests: make sure a dedicated test database exists with the latest schema.
export default async function setup() {
  const adminUrl = TEST_DATABASE_URL.replace(/\/[^/]+$/, "/postgres");
  const dbName = TEST_DATABASE_URL.split("/").pop()!;
  if (!/^[a-z0-9_]+_test$/.test(dbName)) throw new Error(`refusing to use non-test database "${dbName}"`);

  const admin = createSequelize(adminUrl);
  try {
    const [rows] = await admin.query(`SELECT 1 FROM pg_database WHERE datname = '${dbName}'`);
    if (rows.length === 0) await admin.query(`CREATE DATABASE ${dbName}`);
  } finally {
    await admin.close();
  }

  const sequelize = createSequelize(TEST_DATABASE_URL);
  try {
    const migrator = createMigrator(sequelize);
    await migrator.down({ to: 0 as never }); // start from a clean schema every run
    await migrator.up();
  } finally {
    await sequelize.close();
  }
}
