import Link from "next/link";
import { ArrowUpRight, Film } from "lucide-react";
import type { ProjectView } from "@/modules/projects/service";
import { projectStatusLabel, projectTypeLabel } from "@/modules/projects/types";
import { coverGradient, initials } from "@/lib/utils/cover";
import styles from "./project-card.module.css";

export function ProjectCard({ project: p }: { project: ProjectView }) {
  return (
    <Link href={`/projects/${p.id}`} className={styles.card}>
      <div className={styles.visual}>
        {p.coverAssetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className={styles.cover}
            src={`/api/media/${p.coverAssetId}/download`}
            alt=""
            loading="lazy"
          />
        ) : (
          <div
            className={styles.placeholder}
            style={{ background: coverGradient(p.id) }}
            aria-hidden="true"
          >
            <span className={styles.frame} />
            <span className={styles.initials}>{initials(p.title)}</span>
            <span className={styles.filmLabel}>YOUR STORY IN THE MAKING</span>
          </div>
        )}
        <span className={styles.type}>
          <Film size={10} />
          {projectTypeLabel(p.type)}
        </span>
        <span className={styles.open} aria-hidden="true">
          <ArrowUpRight size={16} />
        </span>
      </div>
      <div className={styles.body}>
        <h3>{p.title}</h3>
        <span className={styles.status} data-status={p.status}>
          <i />
          {projectStatusLabel(p.status)}
        </span>
      </div>
    </Link>
  );
}
