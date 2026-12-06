import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { UniqueConstraintError } from "sequelize";
import { getSequelize } from "@/server/database/connection";
import { User } from "@/server/database/models/user";
import { Session } from "@/server/database/models/session";
import { createMigrator } from "@/server/database/migrator";

const sequelize = getSequelize();

beforeEach(async () => {
  await sequelize.query("TRUNCATE users CASCADE");
});

afterAll(async () => {
  await sequelize.close();
});

const newUser = (email = "ada@example.com") => User.create({ email, passwordHash: "x", name: "Ada" });

describe("migrations", () => {
  it("are all applied and none pending", async () => {
    const migrator = createMigrator(sequelize);
    expect((await migrator.pending()).length).toBe(0);
    expect((await migrator.executed()).map((m) => m.name)).toEqual(["0001_users.ts", "0002_sessions.ts", "0003_auth_tokens_and_attempts.ts", "0004_organizations.ts", "0005_media.ts", "0006_projects.ts", "0007_scripts.ts", "0008_breakdown.ts", "0009_storyboards.ts", "0010_moodboards.ts", "0011_floor_plans.ts", "0012_sketch_takes.ts", "0013_comments_tasks_notifications.ts", "0014_document_scripts.ts", "0015_shot_lists.ts", "0016_schedule.ts", "0017_production_management.ts", "0018_call_sheets.ts", "0019_budget_post.ts", "0020_foreign_key_indexes.ts", "0021_shot_numbers.ts", "0022_resource_unavailability.ts", "0023_character_notes.ts", "0024_change_email.ts"]);
  });
});

describe("users", () => {
  it("stores and reads a user with generated id and timestamps", async () => {
    const u = await newUser();
    const found = await User.findByPk(u.id);
    expect(found?.email).toBe("ada@example.com");
    expect(found?.createdAt).toBeInstanceOf(Date);
    expect(found?.emailVerifiedAt).toBeNull();
  });

  it("treats emails as case-insensitively unique", async () => {
    await newUser("ada@example.com");
    await expect(newUser("ADA@Example.com")).rejects.toBeInstanceOf(UniqueConstraintError);
  });
});

describe("sessions", () => {
  const session = (userId: string, tokenHash = "hash-1") =>
    Session.create({
      userId,
      tokenHash,
      userAgent: null,
      ip: null,
      expiresAt: new Date(Date.now() + 3600_000),
    });

  it("requires a real user", async () => {
    await expect(session("00000000-0000-4000-8000-000000000000")).rejects.toThrow();
  });

  it("keeps token hashes unique", async () => {
    const u = await newUser();
    await session(u.id, "same");
    await expect(session(u.id, "same")).rejects.toBeInstanceOf(UniqueConstraintError);
  });

  it("is deleted with its user", async () => {
    const u = await newUser();
    await session(u.id);
    await u.destroy();
    expect(await Session.count()).toBe(0);
  });
});
