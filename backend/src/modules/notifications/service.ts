import { z } from "zod";
import { Op, type Transaction } from "sequelize";
import { parse } from "@/server/validation";
import { authorize, isUuid } from "@/server/permissions/authorize";
import { Notification } from "@/server/database/models/collab";
import { User } from "@/server/database/models/user";

export type NotificationView = { id: string; kind: string; title: string; body: string | null; link: string | null; actorName: string | null; read: boolean; createdAt: Date };

const MAX_LIST = 100;

/**
 * Write in-app notifications inside the caller's transaction, so a notification exists exactly when the change that
 * caused it does. People are never notified about their own actions; duplicates in `recipientIds` collapse to one.
 */
export async function notifyUsers(
  t: Transaction,
  n: { organizationId: string; recipientIds: string[]; actorId: string | null; kind: string; title: string; body?: string | null; link?: string | null },
): Promise<number> {
  const recipients = [...new Set(n.recipientIds)].filter((id) => id !== n.actorId);
  if (recipients.length === 0) return 0;
  await Notification.bulkCreate(
    recipients.map((userId) => ({ organizationId: n.organizationId, userId, kind: n.kind, title: n.title.slice(0, 200), body: n.body ? n.body.slice(0, 300) : null, link: n.link ?? null, actorId: n.actorId })),
    { transaction: t },
  );
  return recipients.length;
}

export async function listNotifications(userId: string, organizationId: string): Promise<{ items: NotificationView[]; unread: number }> {
  await authorize(userId, "org:view", organizationId);
  const rows = await Notification.findAll({ where: { organizationId, userId }, order: [["createdAt", "DESC"], ["id", "DESC"]], limit: MAX_LIST });
  const actors = new Map((await User.findAll({ where: { id: { [Op.in]: [...new Set(rows.map((r) => r.actorId).filter((x): x is string => !!x))] } } })).map((u) => [u.id, u.name]));
  return {
    items: rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, link: r.link, actorName: r.actorId ? (actors.get(r.actorId) ?? null) : null, read: r.readAt !== null, createdAt: r.createdAt })),
    unread: await Notification.count({ where: { organizationId, userId, readAt: null } }),
  };
}

export async function unreadCount(userId: string, organizationId: string): Promise<number> {
  await authorize(userId, "org:view", organizationId);
  return Notification.count({ where: { organizationId, userId, readAt: null } });
}

const markSchema = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string()).min(1).max(200) })]);

/** Mark some or all of the caller's own notifications as read. Other people's ids are silently ignored. */
export async function markNotificationsRead(userId: string, organizationId: string, input: unknown): Promise<{ marked: number }> {
  await authorize(userId, "org:view", organizationId);
  const data = parse(markSchema, input);
  const where = "all" in data ? { organizationId, userId, readAt: null } : { organizationId, userId, readAt: null, id: { [Op.in]: data.ids.filter(isUuid) } };
  const [marked] = await Notification.update({ readAt: new Date() }, { where });
  return { marked };
}
