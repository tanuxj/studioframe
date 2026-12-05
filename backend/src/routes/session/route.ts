import { route, json } from "@/server/http/api";
import { getCurrentUser } from "@/server/auth/current-user";
import { getActiveOrganization } from "@/server/auth/active-org";
import { ROLE_PERMISSIONS } from "@/server/permissions/defaults";
import { unreadCount } from "@/modules/notifications/service";

/** Who is signed in, which organization they are working in, and what their role allows. Visitors get null. */
export async function GET(req: Request) {
  return route(req, async () => {
    const user = await getCurrentUser();
    if (!user) return json(null);
    const { active, all } = await getActiveOrganization(user.id);
    return json({
      user: { id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified },
      organization: active,
      organizations: all,
      permissions: active ? Array.from(ROLE_PERMISSIONS[active.role]) : [],
      unread: active ? await unreadCount(user.id, active.id) : 0,
    });
  });
}
