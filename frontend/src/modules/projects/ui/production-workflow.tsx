import Link from "next/link";
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clapperboard,
  Layers,
  ListTree,
  PenLine,
  Scissors,
} from "lucide-react";
import type { ProjectStatus } from "@/modules/projects/types";
import styles from "./production-workflow.module.css";

const CURRENT: Partial<Record<ProjectStatus, string>> = {
  development: "write",
  pre_production: "plan",
  production: "shoot",
  post_production: "finish",
  wrapped: "finish",
};

/** Status identifies the current stage, without assuming that earlier tools are complete. */
export function ProductionWorkflow({
  projectId,
  writingPath,
  status,
}: {
  projectId: string;
  writingPath: string;
  status: ProjectStatus;
}) {
  const steps = [
    { key: "write", label: "Write", path: writingPath, icon: PenLine },
    {
      key: "breakdown",
      label: "Breakdown",
      path: "/breakdown",
      icon: ListTree,
    },
    {
      key: "visualize",
      label: "Visualize",
      path: "/storyboards",
      icon: Layers,
    },
    { key: "plan", label: "Plan", path: "/stripboard", icon: CalendarDays },
    { key: "shoot", label: "Shoot", path: "/call-sheets", icon: Clapperboard },
    { key: "finish", label: "Finish", path: "/post", icon: Scissors },
  ];
  return (
    <nav className={styles.workflow} aria-label="Production workflow">
      <ol className={styles.steps}>
        {steps.map((step, index) => {
          const current = CURRENT[status] === step.key;
          return (
            <li key={step.key}>
              <Link
                href={`/projects/${projectId}${step.path}`}
                aria-current={current ? "step" : undefined}
              >
                <step.icon size={16} strokeWidth={1.6} aria-hidden="true" />
                <span>{step.label}</span>
                {current &&
                  (status === "wrapped" ? (
                    <Check size={12} aria-label="Wrapped" />
                  ) : (
                    <span
                      className={styles.currentDot}
                      aria-label="Current stage"
                    />
                  ))}
              </Link>
              {index < steps.length - 1 && (
                <ChevronRight
                  size={12}
                  className={styles.chevron}
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
