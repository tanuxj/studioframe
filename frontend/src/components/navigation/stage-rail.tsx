"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavIcon } from "@/components/icons/nav-icons";
import { cn } from "@/lib/utils/cn";
import { findActive, projectStages, toolHref, type ProjectStage } from "./nav-config";
import styles from "./navigation.module.css";

export function StageRail({ projectId, stages = projectStages }: { projectId: string; stages?: ProjectStage[] }) {
  const pathname = usePathname();
  return <StageRailView projectId={projectId} pathname={pathname} stages={stages} />;
}

/**
 * Project sidebar: one labelled item per stage. Below the laptop width the labels hide and the title attribute is the tooltip.
 * The tools inside a stage are the section tabs above the page (see SectionTabsView).
 */
export function StageRailView({ projectId, pathname, stages = projectStages }: { projectId: string; pathname: string; stages?: ProjectStage[] }) {
  const active = findActive(projectId, pathname);
  // Stages stay in order; consecutive stages of one phase share a small heading.
  const groups: { name: string; stages: ProjectStage[] }[] = [];
  for (const st of stages) {
    const last = groups[groups.length - 1];
    if (last && last.name === st.group) last.stages.push(st);
    else groups.push({ name: st.group, stages: [st] });
  }
  return (
    <nav aria-label="Project" className={styles.rail}>
      {groups.map((g) => (
        <div key={g.name} className={styles.railGroup}>
          <p className={styles.railHeading}>{g.name}</p>
          <ul>
            {g.stages.map((stage) => {
              const first = stage.tools.find((t) => t.available);
              const current = active?.stage.key === stage.key;
              return (
                <li key={stage.key}>
                  {first ? (
                    <Link href={toolHref(projectId, first)} className={cn(styles.stage, current && styles.active)} title={stage.label} aria-current={current && active?.tool.key === first.key ? "page" : undefined}>
                      <NavIcon id={stage.key} />
                      <span className={styles.stageLabel}>{stage.label}</span>
                    </Link>
                  ) : (
                    <span className={cn(styles.stage, styles.soon)} aria-disabled="true" title={`${stage.label} (not available yet)`}>
                      <NavIcon id={stage.key} />
                      <span className={styles.stageLabel}>{stage.label}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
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
    <nav aria-label={`${stage.label} sections`} className={styles.tabs}>
      {stage.kicker && <p className={styles.tabsKicker}>{stage.kicker}</p>}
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
