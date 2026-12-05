import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { getSequelize } from "@/server/database/connection";

/**
 * The API over real HTTP: Express, the route adapter, cookies, same-origin rule and error mapping.
 * Service rules are covered in the other integration tests; this file proves the wiring around them.
 */

const sequelize = getSequelize();
let server: Server;
let base: string;
const ORIGIN = "http://localhost:3000";
process.env.APP_URL = ORIGIN;

type Jar = Map<string, string>;
const newJar = (): Jar => new Map();

async function call(jar: Jar | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const cookie = jar ? [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ") : "";
  const res = await fetch(base + path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(method !== "GET" ? { origin: ORIGIN } : {}), ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const line of res.headers.getSetCookie()) {
    const [pair, ...attrs] = line.split(";").map((s) => s.trim());
    const eq = pair.indexOf("=");
    const name = pair.slice(0, eq);
    const expired = attrs.some((a) => /^max-age=0$/i.test(a));
    if (expired) jar?.delete(name);
    else jar?.set(name, decodeURIComponent(pair.slice(eq + 1)));
  }
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

async function signUp(jar: Jar, name: string) {
  const r = await call(jar, "POST", "/api/auth/sign-up", { name, email: `${name}@example.com`, password: "correct horse battery" });
  expect(r.status).toBe(201);
  return r.json.data.user as { id: string };
}

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => {
  await sequelize.query("TRUNCATE users, organizations CASCADE");
});
afterAll(async () => {
  await new Promise((r) => server.close(r));
  await sequelize.close();
});

describe("platform", () => {
  it("answers the health probe", async () => {
    const r = await call(null, "GET", "/api/health");
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ data: { status: "ok" } });
  });

  it("answers unknown API paths with a JSON 404", async () => {
    const r = await call(null, "GET", "/api/nope");
    expect(r.status).toBe(404);
    expect(r.json.error.code).toBe("not_found");
  });

  it("never reveals the framework in headers", async () => {
    const r = await call(null, "GET", "/api/health");
    expect(r.headers.get("x-powered-by")).toBeNull();
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("reports an unreadable body as a clean 400", async () => {
    const jar = newJar();
    await signUp(jar, "dora");
    const res = await fetch(base + "/api/organizations", { method: "POST", headers: { origin: ORIGIN, cookie: [...jar].map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; "), "content-type": "application/json" }, body: "{not json" });
    expect(res.status).toBe(400);
  });
});

describe("sessions and cookies", () => {
  it("visitors get a null session and are refused everywhere else", async () => {
    expect((await call(null, "GET", "/api/session")).json).toEqual({ data: null });
    expect((await call(null, "GET", "/api/projects")).status).toBe(401);
    expect((await call(null, "GET", "/api/organization/members")).status).toBe(401);
  });

  it("sign-up sets an HttpOnly session cookie and the session shows the user", async () => {
    const jar = newJar();
    const res = await fetch(base + "/api/auth/sign-up", { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json" }, body: JSON.stringify({ name: "dora", email: "dora@example.com", password: "correct horse battery" }) });
    const cookie = res.headers.getSetCookie().join("\n");
    expect(res.status).toBe(201);
    expect(cookie).toMatch(/sf_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    await signUp(jar, "eve");
    const s = (await call(jar, "GET", "/api/session")).json.data;
    expect(s.user.name).toBe("eve");
    expect(s.organization).toBeNull();
    expect(s.permissions).toEqual([]);
  });

  it("creating an organization makes it active and lists the permissions of the role", async () => {
    const jar = newJar();
    await signUp(jar, "dora");
    const created = await call(jar, "POST", "/api/organizations", { name: "Acme Films" });
    expect(created.status).toBe(201);
    const s = (await call(jar, "GET", "/api/session")).json.data;
    expect(s.organization).toMatchObject({ name: "Acme Films", role: "owner" });
    expect(s.permissions).toContain("project:create");
    expect(s.permissions).toContain("schedule:edit");
  });

  it("wrong passwords are refused without a cookie", async () => {
    const jar = newJar();
    await signUp(newJar(), "dora");
    const r = await call(jar, "POST", "/api/auth/sign-in", { email: "dora@example.com", password: "nope nope nope nope" });
    expect(r.status).toBe(401);
    expect(jar.size).toBe(0);
  });

  it("sign-out ends the session", async () => {
    const jar = newJar();
    await signUp(jar, "dora");
    expect((await call(jar, "GET", "/api/session")).json.data).not.toBeNull();
    const old = new Map(jar);
    await call(jar, "POST", "/api/auth/sign-out");
    expect(jar.has("sf_session")).toBe(false);
    expect((await call(old, "GET", "/api/session")).json.data).toBeNull(); // the old token is dead server-side too
  });
});

describe("same-origin rule", () => {
  it("refuses writes without an Origin header or from another site", async () => {
    const jar = newJar();
    await signUp(jar, "dora");
    await call(jar, "POST", "/api/organizations", { name: "Acme" });
    const none = await call(jar, "POST", "/api/projects", { title: "X", type: "short_film" }, { origin: "" });
    expect(none.status).toBe(403);
    const evil = await call(jar, "POST", "/api/projects", { title: "X", type: "short_film" }, { origin: "https://evil.example" });
    expect(evil.status).toBe(403);
    expect((await call(jar, "GET", "/api/projects")).json.data).toEqual([]);
  });

  it("also guards the sign-in and sign-up endpoints", async () => {
    const r = await call(null, "POST", "/api/auth/sign-in", { email: "a@b.co", password: "x" }, { origin: "https://evil.example" });
    expect(r.status).toBe(403);
  });
});

describe("tenancy over HTTP", () => {
  async function workspace(name: string) {
    const jar = newJar();
    await signUp(jar, name);
    await call(jar, "POST", "/api/organizations", { name: `${name} films` });
    const p = await call(jar, "POST", "/api/projects", { title: `${name} project`, type: "short_film" });
    expect(p.status).toBe(201);
    return { jar, projectId: p.json.data.id as string };
  }

  it("creates, reads and lists projects, and a rival organization gets not-found", async () => {
    const a = await workspace("dora");
    const b = await workspace("rob");
    expect((await call(a.jar, "GET", "/api/projects")).json.data.map((p: { id: string }) => p.id)).toEqual([a.projectId]);
    expect((await call(a.jar, "GET", `/api/projects/${a.projectId}`)).json.data.title).toBe("dora project");
    expect((await call(b.jar, "GET", `/api/projects/${a.projectId}`)).status).toBe(404);
    expect((await call(b.jar, "PATCH", `/api/projects/${a.projectId}`, { title: "hijack", type: "short_film", status: "development" })).status).toBe(404);
    expect((await call(b.jar, "GET", `/api/projects/${a.projectId}/schedules`)).status).toBe(404);
    expect((await call(b.jar, "DELETE", `/api/projects/${a.projectId}`, { confirm: "dora project" })).status).toBe(404);
  });

  it("deleting a project needs its title typed", async () => {
    const a = await workspace("dora");
    expect((await call(a.jar, "DELETE", `/api/projects/${a.projectId}`, { confirm: "wrong" })).status).toBe(400);
    expect((await call(a.jar, "DELETE", `/api/projects/${a.projectId}`, { confirm: "dora project" })).status).toBe(200);
    expect((await call(a.jar, "GET", `/api/projects/${a.projectId}`)).status).toBe(404);
  });

  it("static routes win over dynamic ones (/schedules/scripts is not a schedule id)", async () => {
    const a = await workspace("dora");
    const r = await call(a.jar, "GET", `/api/projects/${a.projectId}/schedules/scripts`);
    expect(r.status).toBe(200);
    expect(r.json.data).toEqual([]);
  });

  it("a member cannot switch to an organization they do not belong to", async () => {
    const a = await workspace("dora");
    const b = await workspace("rob");
    const bOrg = (await call(b.jar, "GET", "/api/session")).json.data.organization.id;
    expect((await call(a.jar, "PUT", "/api/organizations/active", { organizationId: bOrg })).status).toBe(404);
    // a forged organization cookie is only a preference: it is checked against real memberships
    a.jar.set("sf_org", bOrg);
    const s = (await call(a.jar, "GET", "/api/session")).json.data;
    expect(s.organization.id).not.toBe(bOrg);
    expect((await call(a.jar, "GET", `/api/projects/${b.projectId}`)).status).toBe(404);
  });
});
