import { createSequelize } from "../src/server/database/connection";
import { createMigrator } from "../src/server/database/migrator";

async function main() {
  const cmd = process.argv[2] ?? "up";
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  const sequelize = createSequelize(url);
  const migrator = createMigrator(sequelize);
  try {
    if (cmd === "up") {
      const done = await migrator.up();
      console.log(done.length ? `applied: ${done.map((m) => m.name).join(", ")}` : "already up to date");
    } else if (cmd === "down") {
      const done = await migrator.down();
      console.log(done.length ? `reverted: ${done.map((m) => m.name).join(", ")}` : "nothing to revert");
    } else if (cmd === "status") {
      console.log("applied:", (await migrator.executed()).map((m) => m.name));
      console.log("pending:", (await migrator.pending()).map((m) => m.name));
    } else {
      throw new Error(`unknown command: ${cmd} (use up | down | status)`);
    }
  } finally {
    await sequelize.close();
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
