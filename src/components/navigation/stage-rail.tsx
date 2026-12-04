"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/icons/icons";
import { cn } from "@/lib/utils/cn";
import { findActive, projectStages, toolHref, type ProjectStage } from "./nav-config";
import styles from "./navigation.module.css";

export function StageRail({ projectId, stages = projectStages }: { projectId: string; stages?: ProjectStage[] }) {
  const pathname = usePathname();
  return <StageRailView projectId={projectId} pathname={pathname} stages={stages} />;
}

/**
 * Compact labelled stage rail. Only the stage that contains the current page is expanded;
 * its tools appear as a short list beneath it. Stages with nothing built yet are shown disabled.
 */
export function StageRailView({ projectId, pathname, stages = projectStages }: { projectId: string; pathname: string; stages?: ProjectStage[] }) {
  const active = findActive(projectId, pathname);
  return (
    <nav aria-label="Project" className={styles.rail}>
      <ul>
        {stages.map((stage) => {
          const open = active?.stage.key === stage.key;
          const firstAvailable = stage.tools.find((t) => t.available);
          const stageActive = open;
          return (
            <li key={stage.key}>
              {firstAvailable ? (
                <Link href={toolHref(projectId, firstAvailable)} className={cn(styles.stage, stageActive && styles.active)} aria-current={stageActive && active?.tool.key === firstAvailable.key ? "page" : undefined}>
                  <Icon name={stage.icon} size={20} />
                  <span>{stage.label}</span>
                </Link>
              ) : (
                <span className={cn(styles.stage, styles.soon)} aria-disabled="true" title="Coming soon">
                  <Icon name={stage.icon} size={20} />
                  <span>{stage.label}</span>
                  <span className="sr-only"> (coming soon)</span>
                </span>
              )}
              {open && stage.tools.length > 1 && (
                <ul className={styles.tools}>
                  {stage.tools.map((tool) => {
                    const toolActive = active?.tool.key === tool.key;
                    return (
                      <li key={tool.key}>
                        {tool.available ? (
                          <Link href={toolHref(projectId, tool)} className={cn(styles.tool, toolActive && styles.toolActive)} aria-current={toolActive ? "page" : undefined}>
                            {tool.label}
                          </Link>
                        ) : (
                          <span className={cn(styles.tool, styles.soon)} aria-disabled="true" title="Coming soon">
                            {tool.label}
                            <span className="sr-only"> (coming soon)</span>
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
