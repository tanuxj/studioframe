import type { IconName } from "@/components/icons/icons";

/**
 * Navigation structure. `available: false` means the page is not built yet: it is shown
 * disabled with a "Soon" marker, never as a link that would 404. Flip it when the module ships.
 */
export type NavItem = { key: string; label: string; icon: IconName; href: string; available: boolean };

export const globalNav: NavItem[] = [
  { key: "home", label: "Home", icon: "studio", href: "/home", available: true },
  { key: "projects", label: "Projects", icon: "reel", href: "/projects", available: false },
  { key: "tasks", label: "My Tasks", icon: "taskSlate", href: "/tasks", available: false },
  { key: "calendar", label: "Calendar", icon: "schedule", href: "/calendar", available: false },
  { key: "contacts", label: "Contacts", icon: "contacts", href: "/contacts", available: false },
  { key: "media", label: "Media Library", icon: "mediaStrip", href: "/media", available: false },
  { key: "notifications", label: "Notifications", icon: "megaphone", href: "/notifications", available: false },
  { key: "settings", label: "Settings", icon: "settings", href: "/settings", available: false },
];

export type ProjectTool = { key: string; label: string; icon: IconName; path: string; available: boolean };
export type ProjectStage = { key: string; label: string; icon: IconName; tools: ProjectTool[] };

/** Path is relative to /projects/:projectId. An empty path is the project overview. */
export const projectStages: ProjectStage[] = [
  {
    key: "overview",
    label: "Overview",
    icon: "reel",
    tools: [{ key: "overview", label: "Overview", icon: "reel", path: "", available: false }],
  },
  {
    key: "write",
    label: "Write",
    icon: "screenplay",
    tools: [
      { key: "development", label: "Development", icon: "documents", path: "/development", available: false },
      { key: "screenplay", label: "Screenplay", icon: "screenplay", path: "/screenplay", available: false },
      { key: "av-scripts", label: "AV Scripts", icon: "avScript", path: "/av-scripts", available: false },
      { key: "short-form", label: "Short-form", icon: "shortForm", path: "/short-form", available: false },
      { key: "docs", label: "Docs", icon: "documents", path: "/docs", available: false },
    ],
  },
  {
    key: "breakdown",
    label: "Breakdown",
    icon: "breakdown",
    tools: [{ key: "breakdown", label: "Breakdown", icon: "breakdown", path: "/breakdown", available: false }],
  },
  {
    key: "visualize",
    label: "Visualize",
    icon: "storyboardFrame",
    tools: [
      { key: "storyboards", label: "Storyboards", icon: "storyboardFrame", path: "/storyboards", available: false },
      { key: "shot-lists", label: "Shot Lists", icon: "shotList", path: "/shot-lists", available: false },
      { key: "moodboards", label: "Moodboards", icon: "moodboard", path: "/moodboards", available: false },
      { key: "floor-plans", label: "Floor Plans", icon: "floorPlan", path: "/floor-plans", available: false },
    ],
  },
  {
    key: "plan",
    label: "Plan",
    icon: "stripboard",
    tools: [
      { key: "stripboard", label: "Stripboard", icon: "stripboard", path: "/stripboard", available: false },
      { key: "schedule", label: "Shooting Schedule", icon: "schedule", path: "/schedule", available: false },
      { key: "cast-crew", label: "Cast & Crew", icon: "castCrew", path: "/cast-crew", available: false },
      { key: "locations", label: "Locations", icon: "location", path: "/locations", available: false },
      { key: "tasks", label: "Tasks", icon: "taskSlate", path: "/tasks", available: false },
      { key: "budget", label: "Budget", icon: "budget", path: "/budget", available: false },
    ],
  },
  {
    key: "shoot",
    label: "Shoot",
    icon: "clapperboard",
    tools: [
      { key: "call-sheets", label: "Call Sheets", icon: "callSheet", path: "/call-sheets", available: false },
      { key: "on-set", label: "On-set", icon: "clapperboard", path: "/on-set", available: false },
    ],
  },
  {
    key: "post",
    label: "Post",
    icon: "timeline",
    tools: [{ key: "post", label: "Post-production", icon: "timeline", path: "/post", available: false }],
  },
  {
    key: "settings",
    label: "Settings",
    icon: "settings",
    tools: [{ key: "settings", label: "Project Settings", icon: "settings", path: "/settings", available: false }],
  },
];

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
