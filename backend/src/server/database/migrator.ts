import path from "node:path";
import { SequelizeStorage, Umzug } from "umzug";
import type { QueryInterface, Sequelize } from "sequelize";

export type MigrationContext = { queryInterface: QueryInterface; sequelize: Sequelize };

export function createMigrator(sequelize: Sequelize) {
  const context: MigrationContext = { queryInterface: sequelize.getQueryInterface(), sequelize };
  return new Umzug<MigrationContext>({
    migrations: {
      glob: ["migrations/*.ts", { cwd: __dirname }],
      resolve: ({ name, path: filePath, context }) => {
        if (!filePath) throw new Error(`migration ${name} has no path`);
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const m = require(path.resolve(filePath));
        return { name, up: () => m.up(context), down: () => m.down(context) };
      },
    },
    context,
    storage: new SequelizeStorage({ sequelize, tableName: "schema_migrations" }),
    logger: undefined,
  });
}
