import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Clapperboard,
  Layers,
  ListTree,
  PenLine,
  Scissors,
} from "lucide-react";
import styles from "./production-workflow.module.css";

/** Direct entry points into the six parts of a production. */
export function ProductionWorkflow({
  projectId,
  writingPath,
}: {
  projectId: string;
  writingPath: string;
}) {
  const steps = [
    {
      label: "Write",
      description: "Shape the story",
      path: writingPath,
      icon: PenLine,
      tone: "write",
    },
    {
      label: "Break down",
      description: "Find every detail",
      path: "/breakdown",
      icon: ListTree,
      tone: "breakdown",
    },
    {
      label: "Visualize",
      description: "See the picture",
      path: "/storyboards",
      icon: Layers,
      tone: "visualize",
    },
    {
      label: "Plan",
      description: "Bring it together",
      path: "/stripboard",
      icon: CalendarDays,
      tone: "plan",
    },
    {
      label: "Shoot",
      description: "Make it happen",
      path: "/call-sheets",
      icon: Clapperboard,
      tone: "shoot",
    },
    {
      label: "Finish",
      description: "Get it out there",
      path: "/post",
      icon: Scissors,
      tone: "post",
    },
  ];
  return (
    <section className={styles.workflow} aria-label="Production workflow">
      <div className={styles.heading}>
        <h2>Your production, connected.</h2>
        <span>Choose where to jump in.</span>
      </div>
      <div className={styles.steps}>
        {steps.map((s, i) => (
          <Link key={s.tone} href={`/projects/${projectId}${s.path}`}>
            <span className={styles.icon} data-tone={s.tone}>
              <s.icon size={17} strokeWidth={1.6} />
            </span>
            <strong>{s.label}</strong>
            <small>{s.description}</small>
            <span className={styles.number}>0{i + 1}</span>
            <ArrowUpRight size={11} className={styles.arrow} />
          </Link>
        ))}
      </div>
    </section>
  );
}
