"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons/icons";
import { cn } from "@/lib/utils/cn";
import { findActive, projectStages, stageAccent, toolHref, type ProjectStage } from "./nav-config";
import styles from "./navigation.module.css";

export function StageRail({ projectId, stages = projectStages }: { projectId: string; stages?: ProjectStage[] }) {
  const pathname = usePathname();
  return <StageRailView projectId={projectId} pathname={pathname} stages={stages} />;
}

/**
 * Narrow dark icon sidebar, one icon per stage. The label shows as a tooltip and is always in the accessible name.
 * The tools inside a stage are the section tabs above the page (see SectionTabsView).
 */
export function StageRailView({ projectId, pathname, stages = projectStages }: { projectId: string; pathname: string; stages?: ProjectStage[] }) {
  const active = findActive(projectId, pathname);
  return (
    <nav aria-label="Project" className={styles.rail}>
      <ul>
        {stages.map((stage) => {
          const first = stage.tools.find((t) => t.available);
          const current = active?.stage.key === stage.key;
          const style = { "--stage": stageAccent(stage.key) } as React.CSSProperties;
          return (
            <li key={stage.key}>
              {first ? (
                <Link href={toolHref(projectId, first)} className={cn(styles.stage, current && styles.active)} style={style} title={stage.label} aria-current={current && active?.tool.key === first.key ? "page" : undefined}>
                  <Icon name={stage.icon} size={20} />
                  <span className={styles.stageLabel}>{stage.label}</span>
                </Link>
              ) : (
                <span className={cn(styles.stage, styles.soon)} style={style} aria-disabled="true" title={`${stage.label} (not available yet)`}>
                  <Icon name={stage.icon} size={20} />
                  <span className={styles.stageLabel}>{stage.label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function SectionTabs({ projectId, stages = projectStages }: { projectId: string; stages?: ProjectStage[] }) {
  const pathname = usePathname();
  return <SectionTabsView projectId={projectId} pathname={pathname} stages={stages} />;
}

/** The tools of the current stage as tabs along the top of the work area. Nothing is drawn for a one-tool stage. */
export function SectionTabsView({ projectId, pathname, stages = projectStages }: { projectId: string; pathname: string; stages?: ProjectStage[] }) {
  const active = findActive(projectId, pathname);
  const stage = active && stages.find((s) => s.key === active.stage.key);
  const tools = stage?.tools.filter((t) => t.available) ?? [];
  if (!active || !stage || tools.length < 2) return null;
  return (
    <nav aria-label={`${stage.label} sections`} className={styles.tabs} style={{ "--stage": stageAccent(stage.key) } as React.CSSProperties}>
      <ul>
        {tools.map((tool) => {
          const on = active.tool.key === tool.key;
          return (
            <li key={tool.key}>
              <Link href={toolHref(projectId, tool)} className={cn(styles.tab, on && styles.tabActive)} aria-current={on ? "page" : undefined}>
                {tool.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
