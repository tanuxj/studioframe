import { afterAll, describe, expect, it } from "vitest";
import { QueryTypes } from "sequelize";
import { getSequelize } from "@/server/database/connection";
import { ROLES } from "@/server/permissions/defaults";

const sequelize = getSequelize();
afterAll(() => sequelize.close());

// The role list lives in code; the database CHECK constraints must accept exactly those keys.
describe("roles vs database constraints", () => {
  it("accepts every role in code on memberships and rejects unknown ones", async () => {
    const [{ def }] = await sequelize.query<{ def: string }>(
      "SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'organization_memberships_role_check'",
      { type: QueryTypes.SELECT },
    );
    for (const role of ROLES) expect(def, role).toContain(`'${role}'`);
    expect((def.match(/'[a-z_]+'/g) ?? []).length).toBe(ROLES.length);
  });

  it("invitations accept the same roles except owner", async () => {
    const [{ def }] = await sequelize.query<{ def: string }>(
      "SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'invitations_role_check'",
      { type: QueryTypes.SELECT },
    );
    for (const role of ROLES) expect(def, role).toContain(`'${role}'`);
    expect(def).toContain("<> 'owner'");
  });
});
