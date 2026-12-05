import { cache } from "react";
import { redirect } from "next/navigation";
import { get } from "./http";
import type { OrganizationView } from "@/modules/organizations/service";

export type Session = {
  user: { id: string; name: string; email: string; emailVerified: boolean };
  organization: OrganizationView | null;
  organizations: OrganizationView[];
  permissions: string[];
  unread: number;
};

/** The signed-in session for this request (one backend call per request), or null for visitors. */
export const getSession = cache(() => get<Session | null>("/session"));

/** The signed-in user, or null. */
export async function getCurrentUser() {
  return (await getSession())?.user ?? null;
}

/** The signed-in user, or a redirect to sign in. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  return session.user;
}

/** A signed-in user working inside an organization (pages that need one). */
export async function requireActiveOrganization() {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!session.organization) redirect("/organizations/new");
  return { user: session.user, org: session.organization, all: session.organizations, permissions: session.permissions, unread: session.unread };
}
