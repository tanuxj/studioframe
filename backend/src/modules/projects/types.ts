/** Project types, statuses and the default writing workspace each type opens. Pure data: safe on client and server. */
export type Workspace = "screenplay" | "av-scripts" | "short-form";

export const PROJECT_TYPES = [
  { key: "feature_film", label: "Feature film", workspace: "screenplay" },
  { key: "short_film", label: "Short film", workspace: "screenplay" },
  { key: "documentary", label: "Documentary", workspace: "screenplay" },
  { key: "episodic_series", label: "Episodic series", workspace: "screenplay" },
  { key: "commercial", label: "Commercial / advertisement", workspace: "av-scripts" },
  { key: "music_video", label: "Music video", workspace: "av-scripts" },
  { key: "branded_content", label: "Branded content", workspace: "av-scripts" },
  { key: "corporate_explainer", label: "Corporate / explainer", workspace: "av-scripts" },
  { key: "youtube_long_form", label: "YouTube / long-form digital", workspace: "short-form" },
  { key: "influencer_campaign", label: "Influencer campaign", workspace: "short-form" },
  { key: "short_form_social", label: "Short-form social", workspace: "short-form" },
  { key: "event_capture", label: "Event / live capture", workspace: "av-scripts" },
  { key: "other", label: "Other", workspace: "screenplay" },
] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number]["key"];
export const PROJECT_TYPE_KEYS = PROJECT_TYPES.map((t) => t.key) as [ProjectType, ...ProjectType[]];
export const projectTypeLabel = (k: string) => PROJECT_TYPES.find((t) => t.key === k)?.label ?? k;
export const defaultWorkspace = (k: string): Workspace => PROJECT_TYPES.find((t) => t.key === k)?.workspace ?? "screenplay";

export const PROJECT_STATUSES = [
  { key: "development", label: "Development" },
  { key: "pre_production", label: "Pre-production" },
  { key: "production", label: "In production" },
  { key: "post_production", label: "Post-production" },
  { key: "wrapped", label: "Wrapped" },
  { key: "on_hold", label: "On hold" },
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]["key"];
export const PROJECT_STATUS_KEYS = PROJECT_STATUSES.map((s) => s.key) as [ProjectStatus, ...ProjectStatus[]];
export const projectStatusLabel = (k: string) => PROJECT_STATUSES.find((s) => s.key === k)?.label ?? k;
