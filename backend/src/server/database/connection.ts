import { Sequelize } from "sequelize";

// Keep one pool per process, including across Next.js dev hot reloads.
const globalForDb = globalThis as unknown as { __sequelize?: Sequelize };

export function createSequelize(url: string): Sequelize {
  return new Sequelize(url, {
    dialect: "postgres",
    logging: false,
    pool: { max: 10, min: 0, idle: 10_000 },
    define: { underscored: true, timestamps: true },
  });
}

export function getSequelize(): Sequelize {
  if (!globalForDb.__sequelize) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalForDb.__sequelize = createSequelize(url);
  }
  return globalForDb.__sequelize;
}
