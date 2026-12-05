import type { IconName } from "@/components/icons/icons";

/**
 * Navigation structure. `available: false` means the page is not built yet: it is shown
 * disabled with a "Soon" marker, never as a link that would 404. Flip it when the module ships.
 */
export type NavItem = { key: string; label: string; icon: IconName; href: string; available: boolean };

export const globalNav: NavItem[] = [
  { key: "home", label: "Home", icon: "studio", href: "/home", available: true },
  { key: "projects", label: "Projects", icon: "reel", href: "/projects", available: true },
  { key: "tasks", label: "Tasks", icon: "taskSlate", href: "/tasks", available: true },
  { key: "calendar", label: "Calendar", icon: "schedule", href: "/calendar", available: false },
  { key: "contacts", label: "Contacts", icon: "contacts", href: "/contacts", available: true },
  { key: "media", label: "Media", icon: "mediaStrip", href: "/media", available: true },
  { key: "notifications", label: "Notifications", icon: "megaphone", href: "/notifications", available: true },
  { key: "settings", label: "Settings", icon: "settings", href: "/settings", available: true },
];

export type ProjectTool = { key: string; label: string; icon: IconName; path: string; available: boolean };
/** `group` is the filmmaking phase the stage belongs to; `kicker` names the set of tabs shown above a stage's page. */
export type ProjectStage = { key: string; label: string; icon: IconName; group: string; kicker?: string; tools: ProjectTool[] };

/** Path is relative to /projects/:projectId. An empty path is the project overview. */
export const projectStages: ProjectStage[] = [
  {
    key: "overview",
    label: "Overview",
    icon: "reel",
    group: "Project",
    tools: [
      { key: "overview", label: "Overview", icon: "reel", path: "", available: true },
      { key: "reports", label: "Reports", icon: "documents", path: "/reports", available: true },
    ],
  },
  {
    key: "write",
    label: "Write",
    icon: "screenplay",
    group: "Pre-production",
    kicker: "Creative work",
    tools: [
      { key: "development", label: "Development", icon: "documents", path: "/development", available: true },
      { key: "screenplay", label: "Screenplay", icon: "screenplay", path: "/screenplay", available: true },
      { key: "av-scripts", label: "AV Scripts", icon: "avScript", path: "/av-scripts", available: true },
      { key: "short-form", label: "Short-form", icon: "shortForm", path: "/short-form", available: true },
      { key: "docs", label: "Documents", icon: "documents", path: "/docs", available: true },
    ],
  },
  {
    key: "breakdown",
    label: "Breakdown",
    icon: "breakdown",
    group: "Pre-production",
    tools: [{ key: "breakdown", label: "Breakdown", icon: "breakdown", path: "/breakdown", available: true }],
  },
  {
    key: "visualize",
    label: "Visualize",
    icon: "storyboardFrame",
    group: "Pre-production",
    tools: [
      { key: "storyboards", label: "Storyboards", icon: "storyboardFrame", path: "/storyboards", available: true },
      { key: "shot-lists", label: "Shot Lists", icon: "shotList", path: "/shot-lists", available: true },
      { key: "moodboards", label: "Moodboards", icon: "moodboard", path: "/moodboards", available: true },
      { key: "floor-plans", label: "Floor Plans", icon: "floorPlan", path: "/floor-plans", available: true },
      { key: "media", label: "Media", icon: "mediaStrip", path: "/media", available: true },
    ],
  },
  {
    key: "plan",
    label: "Plan",
    icon: "stripboard",
    group: "Pre-production",
    tools: [
      { key: "stripboard", label: "Stripboard", icon: "stripboard", path: "/stripboard", available: true },
      { key: "schedule", label: "Shooting Schedule", icon: "schedule", path: "/schedule", available: true },
      { key: "cast-crew", label: "Cast & Crew", icon: "castCrew", path: "/cast-crew", available: true },
      { key: "departments", label: "Departments", icon: "contacts", path: "/departments", available: true },
      { key: "locations", label: "Locations", icon: "location", path: "/locations", available: true },
      { key: "tasks", label: "Tasks", icon: "taskSlate", path: "/tasks", available: true },
      { key: "budget", label: "Budget", icon: "budget", path: "/budget", available: true },
    ],
  },
  {
    key: "shoot",
    label: "Shoot",
    icon: "clapperboard",
    group: "Production",
    tools: [
      { key: "call-sheets", label: "Call Sheets", icon: "callSheet", path: "/call-sheets", available: true },
      { key: "on-set", label: "On-set", icon: "clapperboard", path: "/on-set", available: true },
    ],
  },
  {
    key: "post",
    label: "Post",
    icon: "timeline",
    group: "Post-production",
    tools: [{ key: "post", label: "Post-production", icon: "timeline", path: "/post", available: true }],
  },
  {
    key: "settings",
    label: "Settings",
    icon: "settings",
    group: "Project settings",
    tools: [{ key: "settings", label: "Project Settings", icon: "settings", path: "/settings", available: true }],
  },
];

const ACCENTS: Record<string, string> = { write: "var(--stage-write)", breakdown: "var(--stage-breakdown)", visualize: "var(--stage-visualize)", plan: "var(--stage-plan)", shoot: "var(--stage-shoot)", post: "var(--stage-shoot)" };
/** The colour of a stage; stages without their own accent (overview, settings) use the primary violet. */
export const stageAccent = (key: string): string => ACCENTS[key] ?? "var(--color-accent)";

/** True when `pathname` is this item's page or a page beneath it. */
export function isActivePath(pathname: string, href: string, exact = false): boolean {
  if (exact) return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

export function toolHref(projectId: string, tool: ProjectTool): string {
  return `/projects/${projectId}${tool.path}`;
}

/** The stage and tool that match the current URL, if any. */
export function findActive(projectId: string, pathname: string): { stage: ProjectStage; tool: ProjectTool } | null {
  const base = `/projects/${projectId}`;
  let best: { stage: ProjectStage; tool: ProjectTool; len: number } | null = null;
  for (const stage of projectStages) {
    for (const tool of stage.tools) {
      const href = base + tool.path;
      const match = tool.path === "" ? pathname === href : isActivePath(pathname, href);
      if (match && (!best || href.length > best.len)) best = { stage, tool, len: href.length };
    }
  }
  return best && { stage: best.stage, tool: best.tool };
}
