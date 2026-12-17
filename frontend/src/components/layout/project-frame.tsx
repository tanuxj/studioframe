"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LayoutGrid, ChevronRight } from "lucide-react";
import { Menu, menuLabel } from "@/components/ui/menu";
import { NavIcon } from "@/components/icons/nav-icons";
import {
  findActive,
  projectStages,
  toolHref,
} from "@/components/navigation/nav-config";
import { cn } from "@/lib/utils/cn";
import styles from "./project-frame.module.css";
import shell from "./app-shell.module.css";

export function ProjectFrame({
  rail,
  tabs,
  children,
}: {
  rail: ReactNode;
  tabs?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const projectId = pathname.match(/^\/projects\/([^/]+)/)?.[1];
  if (!projectId || projectId === "new")
    return (
      <div className={shell.project} data-chrome-project="">
        <div data-chrome="rail" style={{ display: "contents" }}>
          {rail}
        </div>
        <div className={shell.work}>
          {tabs}
          {children}
        </div>
      </div>
    );
  const active = findActive(projectId, pathname);
  const writing = active?.stage.key === "write";
  const editor = /\/(screenplay|short-form|breakdown)\/[^/]+$/.test(pathname);
  const tools = writing
    ? projectStages.find((s) => s.key === "write")!.tools
    : (active?.stage.tools ?? []);
  return (
    <div
      className={cn(styles.project, editor && styles.editor)}
      data-chrome-project=""
    >
      <div className={styles.navigation} data-chrome="project-navigation">
        <Menu
          label="Project modules"
          align="left"
          trigger={
            <>
              <LayoutGrid size={15} />
              <span>{active?.stage.label ?? "Project"}</span>
              <ChevronDown size={12} />
            </>
          }
          entries={projectStages.flatMap((stage) => [
            menuLabel(stage.label),
            ...stage.tools
              .filter((t) => t.available)
              .map((tool) => ({
                kind: "item" as const,
                label: tool.label,
                href: toolHref(projectId, tool),
                icon: <NavIcon id={stage.key} />,
              })),
          ])}
        />
        <ChevronRight size={12} className={styles.chevron} />
        <nav
          aria-label={
            writing
              ? "Writing modules"
              : `${active?.stage.label ?? "Project"} modules`
          }
          className={styles.modules}
        >
          {tools
            .filter((t) => t.available)
            .map((tool) => (
              <Link
                key={tool.key}
                href={toolHref(projectId, tool)}
                aria-current={
                  active?.tool.key === tool.key ? "page" : undefined
                }
              >
                {tool.label}
              </Link>
            ))}
        </nav>
        {pathname !== `/projects/${projectId}` && (
          <Link href={`/projects/${projectId}`} className={styles.overview}>
            Project overview
          </Link>
        )}
      </div>
      <div className={styles.work}>{children}</div>
    </div>
  );
}
