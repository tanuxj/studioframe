import { Bell, CalendarDays, CalendarRange, Clapperboard, Contact, FolderKanban, House, Images, Layers, LayoutDashboard, ListChecks, ListTree, PenLine, Scissors, Settings, type LucideIcon } from "lucide-react";

/**
 * Navigation icons: Lucide outline icons, one stroke weight, one size. Keys are the navigation keys from nav-config
 * (global items and project stages), so a new item only needs an entry here.
 */
const NAV_ICONS: Record<string, LucideIcon> = {
  // application sidebar
  home: House,
  projects: FolderKanban,
  tasks: ListChecks,
  calendar: CalendarDays,
  contacts: Contact,
  media: Images,
  notifications: Bell,
  settings: Settings,
  // project sidebar
  overview: LayoutDashboard,
  write: PenLine,
  breakdown: ListTree,
  visualize: Layers,
  plan: CalendarRange,
  shoot: Clapperboard,
  post: Scissors,
};

export function NavIcon({ id, size = 18, className }: { id: string; size?: 16 | 18 | 20; className?: string }) {
  const Glyph = NAV_ICONS[id] ?? LayoutDashboard;
  return <Glyph size={size} strokeWidth={1.75} aria-hidden="true" focusable="false" className={className} />;
}
