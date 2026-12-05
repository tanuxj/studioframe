import { AppError } from "@/server/errors";
import { getSessionUser } from "@/modules/auth/service";
import { readSessionCookie } from "./session-cookie";

/** The signed-in user for this request, or null. */
export async function getCurrentUser() {
  return getSessionUser(readSessionCookie());
}

/** For endpoints that need a user: answers 401 for visitors. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new AppError("unauthenticated", "Sign in to continue.");
  return user;
}
