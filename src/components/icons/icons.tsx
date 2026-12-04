import type { ReactNode, SVGProps } from "react";

/**
 * StudioFrame production icon set.
 * One grid (24x24 viewBox), one stroke weight (1.5), round caps/joins, monochrome via currentColor.
 * Names describe the production meaning, not the shape. Sizes: 16 / 20 / 24.
 */
export type IconSize = 16 | 20 | 24;

export type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: IconSize; title?: string };

function make(paths: ReactNode) {
  return function Icon({ size = 20, title, ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        role={title ? "img" : undefined}
        aria-label={title}
        aria-hidden={title ? undefined : true}
        focusable="false"
        {...rest}
      >
        {paths}
      </svg>
    );
  };
}

/** Director's chair. */
export const IconStudio = make(
  <>
    <rect x="8" y="3.5" width="8" height="5" rx="0.8" />
    <path d="M5.5 12h13M7 12l10 9M17 12L7 21M7 12v-3M17 12v-3" />
  </>,
);
/** Film reel. */
export const IconReel = make(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="1.6" />
    <circle cx="12" cy="6.8" r="1.1" />
    <circle cx="12" cy="17.2" r="1.1" />
    <circle cx="6.8" cy="12" r="1.1" />
    <circle cx="17.2" cy="12" r="1.1" />
  </>,
);
/** Slate with a check: tasks. */
export const IconTaskSlate = make(
  <>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M4 9h16M8.5 14.5l2.5 2.5 4.5-5" />
  </>,
);
/** Shooting-day calendar. */
export const IconSchedule = make(
  <>
    <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <circle cx="12" cy="15" r="2" />
  </>,
);
/** Contact card with index tabs. */
export const IconContacts = make(
  <>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
    <circle cx="12" cy="10" r="2.2" />
    <path d="M8.5 16.5c.7-2 2-2.8 3.5-2.8s2.8.8 3.5 2.8M19 7h1.5M19 12h1.5M19 17h1.5" />
  </>,
);
/** Film strip: media library. */
export const IconMediaStrip = make(
  <>
    <rect x="3.5" y="5" width="17" height="14" rx="1" />
    <path d="M7.5 5v14M16.5 5v14M5.5 8v1M5.5 11.5v1M5.5 15v1M18.5 8v1M18.5 11.5v1M18.5 15v1" />
  </>,
);
/** Megaphone: calls and notifications on set. */
export const IconMegaphone = make(
  <>
    <path d="M4 10v4h3l8 4V6L7 10z" />
    <path d="M18 9.5a3.5 3.5 0 0 1 0 5" />
  </>,
);
/** Sliders: settings. */
export const IconSettings = make(
  <>
    <path d="M4 7h8M18 7h2M4 17h2M12 17h8" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </>,
);

/** Formatted script page. */
export const IconScreenplay = make(
  <>
    <path d="M6 3h8l4 4v14H6z" />
    <path d="M14 3v4h4M9 11h6M9 14h6M9 17h3" />
  </>,
);
/** Two-column video / audio page. */
export const IconAvScript = make(
  <>
    <rect x="4" y="4" width="16" height="16" rx="1.5" />
    <path d="M12 4v16M6.5 9h3M6.5 12h3M14.5 9h3M14.5 12h3M14.5 15h3" />
  </>,
);
/** Vertical phone frame with beats. */
export const IconShortForm = make(
  <>
    <rect x="7" y="3" width="10" height="18" rx="2" />
    <path d="M10 8h4M10 12h4M10 16h2" />
  </>,
);
/** Script excerpt with a highlighted, tagged line. */
export const IconBreakdown = make(
  <>
    <path d="M4 6h16M4 18h16" />
    <rect x="4" y="9.5" width="11" height="5" rx="1" />
    <path d="M18 12h2" />
  </>,
);
/** Storyboard grid with a sketched frame. */
export const IconStoryboardFrame = make(
  <>
    <rect x="3.5" y="4" width="8" height="7" rx="1" />
    <rect x="12.5" y="4" width="8" height="7" rx="1" />
    <rect x="3.5" y="13" width="8" height="7" rx="1" />
    <path d="M13 19l3-4 2 2 2.5-3" />
  </>,
);
/** Camera with a slate bar: shot lists. */
export const IconShotList = make(
  <>
    <path d="M3.5 5.5h9" />
    <rect x="3.5" y="8" width="12" height="9.5" rx="1.5" />
    <path d="M15.5 11.5L21 9v8l-5.5-2.5" />
  </>,
);
/** Pinboard of stills. */
export const IconMoodboard = make(
  <>
    <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
    <rect x="7" y="7" width="5" height="5" />
    <rect x="13.5" y="10" width="4" height="7" />
  </>,
);
/** Overhead blocking diagram with a door swing. */
export const IconFloorPlan = make(
  <>
    <rect x="4" y="4" width="16" height="16" />
    <path d="M4 13h7M11 13v7M15 8.5a3 3 0 0 1 3 3" />
  </>,
);
/** Production strips. */
export const IconStripboard = make(
  <>
    <rect x="3.5" y="5" width="17" height="3.5" rx="0.8" />
    <rect x="3.5" y="10.25" width="12" height="3.5" rx="0.8" />
    <rect x="3.5" y="15.5" width="15" height="3.5" rx="0.8" />
  </>,
);
/** Call sheet on a clipboard. */
export const IconCallSheet = make(
  <>
    <rect x="5" y="4.5" width="14" height="16.5" rx="1.5" />
    <path d="M9 4.5V3h6v1.5M8.5 11h7M8.5 14h7M8.5 17h4" />
  </>,
);
/** Name badge: cast and crew. */
export const IconCastCrew = make(
  <>
    <rect x="4" y="5" width="16" height="14" rx="1.5" />
    <circle cx="9.5" cy="11" r="2" />
    <path d="M6.5 16c.6-1.6 1.8-2.3 3-2.3s2.4.7 3 2.3M14.5 10h3M14.5 13h3" />
  </>,
);
/** Location pin over a ground line. */
export const IconLocation = make(
  <>
    <path d="M12 3a5 5 0 0 1 5 5c0 3.5-5 9-5 9s-5-5.5-5-9a5 5 0 0 1 5-5z" />
    <circle cx="12" cy="8" r="1.8" />
    <path d="M5 21h14" />
  </>,
);
/** Production folder. */
export const IconDocuments = make(
  <>
    <path d="M3.5 7.5v11a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H12l-2-2.5H4.5a1 1 0 0 0-1 1z" />
    <path d="M7 14h10" />
  </>,
);
/** Production ledger. */
export const IconBudget = make(
  <>
    <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
    <path d="M8.5 3.5v17M11.5 8h4.5M11.5 12h4.5M11.5 16h2.5" />
  </>,
);
/** Clapperboard: on set. */
export const IconClapperboard = make(
  <>
    <rect x="3.5" y="9.5" width="17" height="10.5" rx="1" />
    <path d="M3.5 9.5l1.2-4.2 15.3-2 .9 3.6" />
    <path d="M8.2 5l-1.4 4.5M13 4.3l-1.4 5" />
  </>,
);
/** Edit timeline with a playhead. */
export const IconTimeline = make(
  <>
    <rect x="5" y="5" width="6" height="3" rx="0.7" />
    <rect x="12" y="10.5" width="7" height="3" rx="0.7" />
    <rect x="7" y="16" width="8" height="3" rx="0.7" />
    <path d="M14 3v18" />
  </>,
);
/** Microphone over a sketch frame: voice-to-sketch. */
export const IconVoiceSketch = make(
  <>
    <rect x="4" y="14" width="16" height="6.5" rx="1.5" />
    <rect x="10" y="3" width="4" height="7" rx="2" />
    <path d="M7.5 9a4.5 4.5 0 0 0 9 0" />
  </>,
);

export const icons = {
  studio: IconStudio,
  reel: IconReel,
  taskSlate: IconTaskSlate,
  schedule: IconSchedule,
  contacts: IconContacts,
  mediaStrip: IconMediaStrip,
  megaphone: IconMegaphone,
  settings: IconSettings,
  screenplay: IconScreenplay,
  avScript: IconAvScript,
  shortForm: IconShortForm,
  breakdown: IconBreakdown,
  storyboardFrame: IconStoryboardFrame,
  shotList: IconShotList,
  moodboard: IconMoodboard,
  floorPlan: IconFloorPlan,
  stripboard: IconStripboard,
  callSheet: IconCallSheet,
  castCrew: IconCastCrew,
  location: IconLocation,
  documents: IconDocuments,
  budget: IconBudget,
  clapperboard: IconClapperboard,
  timeline: IconTimeline,
  voiceSketch: IconVoiceSketch,
} as const;

export type IconName = keyof typeof icons;

export function Icon({ name, ...props }: IconProps & { name: IconName }) {
  const Component = icons[name];
  return <Component {...props} />;
}
