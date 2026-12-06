import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Structural guards: they fail when someone adds an entry point that skips the choke points.
 * They complement the behavioural tenancy tests in tests/integration.
 */
const root = path.resolve(__dirname, "../../src");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}

/** Routes that are not organization-scoped, each with the reason. Everything else must use orgRoute. */
const NOT_ORG_SCOPED = [
  "routes/health/", // liveness probe, no data
  "routes/session/", // who is signed in; answers null for visitors
  "routes/auth/", // sign-up, sign-in and the token flows
  "routes/shared/", // public share links: the token is the credential
  "routes/organizations/", // my organizations: listing, creating, switching (membership-checked)
  "routes/account/", // my password and my signed-in devices: scoped to the user, never to an organization
  "routes/invitations/", // the single-use invitation token is the authority
];

describe("API routes", () => {
  const routes = walk("routes").filter((f) => f.endsWith("route.ts"));
  const scoped = routes.filter((f) => !NOT_ORG_SCOPED.some((p) => f.startsWith(p)));

  it("finds the routes this guard is meant to cover", () => {
    expect(scoped.length).toBeGreaterThanOrEqual(60);
  });

  it.each(scoped)("%s goes through orgRoute (auth, active organization, same-origin on writes)", (file) => {
    const src = read(file);
    expect(src).toContain("orgRoute(");
    // Handlers never read the organization from the request: it comes from the server-side selection.
    expect(src).not.toMatch(/searchParams\.get\(["']org/i);
    expect(src).not.toMatch(/organizationId\s*[:=]\s*(?:body|json|data)b/);
  });

  it.each(routes.filter((f) => NOT_ORG_SCOPED.some((p) => f.startsWith(p)) && !f.startsWith("routes/health/") && !f.startsWith("routes/session/")))("%s still checks the same origin on writes", (file) => {
    expect(read(file)).toMatch(/(route|userRoute|publicRoute)\(req/);
  });

  it("every route file uses a wrapper that applies the same-origin rule", () => {
    for (const f of routes.filter((r) => !r.startsWith("routes/health/"))) {
      expect(read(f), f).toMatch(/(orgRoute|userRoute|publicRoute|route)\(/);
    }
  });
});

/** Deliberate exceptions, each with the reason it is safe. Adding to this list needs a reviewer's eye. */
const NO_AUTHORIZE = new Set([
  "listMyOrganizations", // only ever returns the caller's own memberships
  "createOrganization", // any signed-in user may create one; the creator becomes its owner
  "acceptInvitation", // the single-use invitation token is the authority; the caller is not a member yet (email must match and be verified)
  "leaveOrganization", // acts on the caller's own membership row, found by (organizationId, userId)
]);

describe("services", () => {
  const services = ["modules/projects/service.ts", "modules/media/service.ts", "modules/organizations/service.ts", "modules/scripts/service.ts", "modules/breakdown/service.ts", "modules/storyboards/service.ts", "modules/moodboards/service.ts", "modules/floorplans/service.ts", "modules/sketch/service.ts", "modules/comments/service.ts", "modules/tasks/service.ts", "modules/notifications/service.ts", "modules/shots/service.ts", "modules/shots/export.ts", "modules/schedule/service.ts", "modules/schedule/export.ts"];

  it.each(services)("%s: every exported async function that takes a user id authorizes", (file) => {
    const src = read(file);
    const chunks = src.split(/\nexport async function /).slice(1);
    for (const chunk of chunks) {
      const name = chunk.slice(0, chunk.indexOf("("));
      const signature = chunk.slice(0, chunk.indexOf("{"));
      if (!/userId: string/.test(signature)) continue; // token-based or internal entry points (previewInvitation, sweeps)
      expect(/authorize\(/.test(chunk) || NO_AUTHORIZE.has(name), `${file}: ${name} must call authorize()`).toBe(true);
    }
  });

  it("project and media queries are always scoped by organizationId", () => {
    for (const file of ["modules/projects/service.ts", "modules/media/service.ts", "modules/scripts/service.ts", "modules/breakdown/service.ts", "modules/storyboards/service.ts", "modules/moodboards/service.ts", "modules/floorplans/service.ts", "modules/sketch/service.ts", "modules/comments/service.ts", "modules/tasks/service.ts", "modules/notifications/service.ts", "modules/shots/service.ts", "modules/shots/export.ts", "modules/schedule/service.ts", "modules/schedule/export.ts"]) {
      const src = read(file);
      for (const m of src.matchAll(/(Project|MediaAsset|UploadIntent|Script|ScriptRevision|BreakdownElement|BreakdownItem|BreakdownScene|Storyboard|StoryboardSequence|StoryboardFrame|Moodboard|MoodboardMember|FloorPlan|SketchTake|Comment|Task|TaskAssignee|Notification|ShotList|Shot|Schedule|ScheduleDay|ScheduleStrip|ScheduleUnavailability|ScheduleVersion)\.(findOne|findAll|count)\(\{ where: \{([^}]*)\}/g)) {
        if (m[3].includes("Op.lt]: cutoff")) continue; // sweepExpiredIntents: a system job over all tenants, never user-triggered
        expect(m[3], `${file}: ${m[0]}`).toMatch(/organizationId/);
      }
    }
  });
});
