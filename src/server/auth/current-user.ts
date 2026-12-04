import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getSessionUser } from "@/modules/auth/service";
import { readSessionCookie } from "./session-cookie";

/**
 * The signed-in user for this request (memoised per request), or null.
 * connection() makes this request-time work: Sequelize reads the clock on every query, which
 * Next.js Cache Components does not allow during prerender / prefetch renders.
 */
export const getCurrentUser = cache(async () => {
  await connection();
  return getSessionUser(await readSessionCookie());
});

/** For pages and actions that need a user: sends visitors to sign in. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return user;
}
