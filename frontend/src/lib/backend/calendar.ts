import { get } from "./http";
import type { CalendarEvent } from "@/modules/calendar/service";

export const getCalendar = (from: string, to: string) => get<{ from: string; to: string; events: CalendarEvent[]; truncated: boolean }>(`/calendar?from=${from}&to=${to}`);
