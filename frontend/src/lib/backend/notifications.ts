import { get } from "./http";
import type { NotificationView } from "@/modules/notifications/service";

export const listNotifications = () => get<{ items: NotificationView[]; unread: number }>("/notifications");
