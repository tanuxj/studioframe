"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArrowRight,
  Clapperboard,
  Grid2X2,
  List,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { ProjectView } from "@/modules/projects/service";
import {
  PROJECT_STATUSES,
  projectStatusLabel,
  projectTypeLabel,
} from "@/modules/projects/types";
import { ProjectCard } from "./project-card";
import styles from "./projects-page.module.css";

export function ProjectLibrary({
  projects,
  archived,
  activeCount,
  archivedCount,
  organization,
  canCreate,
  initialStatus = "",
}: {
  projects: ProjectView[];
  archived: boolean;
  activeCount: number;
  archivedCount: number;
  organization: string;
  canCreate: boolean;
  initialStatus?: string;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(initialStatus);
  const [sort, setSort] = useState("recent");
  const [view, setView] = useState<"grid" | "list">("grid");
  const items = projects
    .filter(
      (p) =>
        (!status || p.status === status) &&
        `${p.title} ${projectTypeLabel(p.type)} ${p.logline ?? ""}`
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.title.localeCompare(b.title)
        : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  return (
    <section className={styles.content} aria-labelledby="projects-heading">
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>THE BIG PICTURE</p>
          <h1 id="projects-heading">
            {archived ? "The archive." : "Your next great story."}
          </h1>
          <p>Every production. Every possibility. One workspace.</p>
        </div>
        {canCreate && (
          <Link href="/projects/new" className={styles.newButton}>
            <Plus size={15} />
            New project
          </Link>
        )}
      </header>
      <nav aria-label="Project filter" className={styles.tabs}>
        <Link href="/projects" aria-current={!archived ? "page" : undefined}>
          All projects<span>{activeCount}</span>
        </Link>
        <Link
          href="/projects?show=archived"
          aria-current={archived ? "page" : undefined}
        >
          <Archive size={13} />
          Archived<span>{archivedCount}</span>
        </Link>
        <span className={styles.organization}>{organization}</span>
      </nav>
      <div className={styles.toolbar}>
        <div className={styles.search}>
          <Search size={15} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a project…"
            aria-label="Search projects"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>
        <select
          aria-label="Filter by project status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All stages</option>
          {PROJECT_STATUSES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Sort projects"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="recent">Recently updated</option>
          <option value="name">Name: A–Z</option>
        </select>
        <div
          className={styles.viewToggle}
          role="group"
          aria-label="Project view"
        >
          <button
            type="button"
            aria-label="Grid view"
            aria-pressed={view === "grid"}
            onClick={() => setView("grid")}
          >
            <Grid2X2 size={15} />
          </button>
          <button
            type="button"
            aria-label="List view"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List size={16} />
          </button>
        </div>
      </div>
      {items.length ? (
        <>
          <p className={styles.resultCount} aria-live="polite">
            {items.length} {items.length === 1 ? "production" : "productions"}
            {status ? ` · ${projectStatusLabel(status)}` : ""}
          </p>
          {view === "grid" ? (
            <ul className={styles.grid}>
              {items.map((p) => (
                <li key={p.id}>
                  <ProjectCard project={p} />
                </li>
              ))}
              {canCreate && !archived && !query && !status && (
                <li>
                  <Link href="/projects/new" className={styles.newCard}>
                    <span>
                      <Plus size={23} strokeWidth={1.3} />
                    </span>
                    <strong>Make something great.</strong>
                    <small>Start a new production</small>
                  </Link>
                </li>
              )}
            </ul>
          ) : (
            <ul className={styles.list}>
              {items.map((p) => (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`}>
                    <span className={styles.listIcon}>
                      <Clapperboard size={18} />
                    </span>
                    <span className={styles.listTitle}>
                      <strong>{p.title}</strong>
                      <small>{projectTypeLabel(p.type)}</small>
                    </span>
                    <span className={styles.listStatus}>
                      {projectStatusLabel(p.status)}
                    </span>
                    <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <div className={styles.empty}>
          <span className={styles.emptyArt}>
            {query || status ? (
              <Search size={28} strokeWidth={1.3} />
            ) : archived ? (
              <Archive size={28} strokeWidth={1.3} />
            ) : (
              <Clapperboard size={32} strokeWidth={1.3} />
            )}
          </span>
          <span className={styles.emptyKicker}>
            {query || status
              ? "LET’S TRY THAT AGAIN"
              : "ALL GOOD STORIES START SOMEWHERE"}
          </span>
          <h2>
            {query || status
              ? "No projects in this frame."
              : archived
                ? "A place for your past productions."
                : "An idea today. A film tomorrow."}
          </h2>
          <p>
            {query || status
              ? "Try a different search or give your filters a fresh start."
              : archived
                ? "Archived projects stay here, ready whenever you need them."
                : canCreate
                  ? "Give your next production a home. Scripts, storyboards, schedules, and your crew — together from day one."
                  : "Projects shared with you will appear here. Ask your producer to add you to the crew."}
          </p>
          {query || status ? (
            <button
              type="button"
              className={styles.reset}
              onClick={() => {
                setQuery("");
                setStatus("");
              }}
            >
              Clear filters
              <X size={13} />
            </button>
          ) : (
            !archived &&
            canCreate && (
              <Link href="/projects/new" className={styles.newButton}>
                Create your first project
                <ArrowRight size={14} />
              </Link>
            )
          )}
        </div>
      )}
    </section>
  );
}
