"use client";

import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./overview.module.css";

/** Always visible on desktop; a disclosure on mobile without duplicating the content. */
export function ProjectDetailsPanel({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <section className={styles.detailsPanel} aria-labelledby={`${id}-heading`}>
      <div className={styles.sectionHead}>
        <h2 id={`${id}-heading`}>Project details</h2>
        <div className={styles.detailsActions}>
          {action}
          <button
            type="button"
            className={styles.detailsToggle}
            aria-expanded={expanded}
            aria-controls={id}
            aria-label={`${expanded ? "Hide" : "Show"} project details`}
            onClick={() => setExpanded((v) => !v)}
          >
            <ChevronDown size={16} />
          </button>
        </div>
      </div>
      <div id={id} className={styles.detailsContent} data-expanded={expanded}>
        {children}
      </div>
    </section>
  );
}
