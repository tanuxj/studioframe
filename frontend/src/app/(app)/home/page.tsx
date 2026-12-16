import { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Circle,
  Clapperboard,
  Film,
  ListChecks,
  Plus,
  PenLine,
  CalendarDays,
  Layers,
  Sparkles,
} from "lucide-react";
import { Banner } from "@/components/feedback/banner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/feedback/skeleton";
import { requireActiveOrganization } from "@/lib/backend/session";
import { resendVerificationAction } from "@/modules/auth/actions";
import { listProjects } from "@/lib/backend/projects";
import { listMyTasks } from "@/lib/backend/production";
import { roleHas } from "@/server/permissions/defaults";
import { ProjectCard } from "@/modules/projects/ui/project-card";
import home from "./home.module.css";

export const metadata = { title: "Home · StudioFrame" };

async function HomeContent() {
  const { user, org } = await requireActiveOrganization();
  const [projects, tasks] = await Promise.all([listProjects(), listMyTasks()]);
  const recent = [...projects]
    .sort(
      (a, b) =>
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    )
    .slice(0, 3);
  const canCreate = roleHas(org.role, "project:create");
  const openTasks = tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  const latest = recent[0];
  const base = latest ? `/projects/${latest.id}` : "/projects";
  const steps = [
    {
      title: "Write your story",
      text: "Give your next idea a place to grow.",
      icon: PenLine,
      href: latest ? base + "/development" : base,
      color: "sand",
    },
    {
      title: "Find your visual language",
      text: "Bring the look and feel into focus.",
      icon: Layers,
      href: latest ? base + "/moodboards" : base,
      color: "lilac",
    },
    {
      title: "Bring the crew together",
      text: "Turn a great idea into a shared plan.",
      icon: CalendarDays,
      href: latest ? base + "/schedule" : base,
      color: "green",
    },
  ];
  const stats = [
    {
      label: "Active projects",
      value: projects.filter(
        (p) => p.status !== "wrapped" && p.status !== "on_hold",
      ).length,
      icon: Film,
      href: "/projects",
    },
    {
      label: "In production",
      value: projects.filter((p) => p.status === "production").length,
      icon: Clapperboard,
      href: "/projects?status=production",
    },
    {
      label: "Tasks to do",
      value: openTasks.length,
      icon: ListChecks,
      href: "/tasks",
    },
    {
      label: "Wrapped projects",
      value: projects.filter((p) => p.status === "wrapped").length,
      icon: Check,
      href: "/projects?status=wrapped",
    },
  ];
  return (
    <div className={home.page}>
      <header className={home.heading}>
        <div>
          <p className={home.eyebrow}>YOUR CREATIVE HOME</p>
          <h1>
            Welcome back, {user.name.split(" ")[0]}.
            <span className={home.greetingDot}>✳</span>
          </h1>
          <p>Big ideas. Small details. All in one place.</p>
        </div>
        {canCreate && (
          <Link href="/projects/new" className={home.primary}>
            <Plus size={15} />
            New project
          </Link>
        )}
      </header>

      <section className={home.hero} aria-labelledby="creative-headline">
        <div className={home.heroCopy}>
          <span className={home.heroKicker}>
            <span /> MADE FOR THE WAY YOU MAKE
          </span>
          <h2 id="creative-headline">
            Less managing.
            <br />
            <em>More making.</em>
          </h2>
          <p>
            From the first spark to the final frame.
            <br />
            Make room for the work you love.
          </p>
          <Link
            href={latest ? base : canCreate ? "/projects/new" : "/projects"}
          >
            {latest ? "Pick up where you left off" : "Start your next story"}
            <ArrowRight size={15} />
          </Link>
        </div>
        <div
          className={home.heroImage}
          role="img"
          aria-label="A quiet alpine lake framed by mountains"
        >
          <div className={home.viewfinder}>
            <span className={home.record}>
              <i /> THE BIG PICTURE
            </span>
            <span className={home.frameNumber}>
              01 / INFINITE POSSIBILITIES
            </span>
            <span className={home.crosshair} />
          </div>
          <div className={home.imageCaption}>
            Every great film starts with a little space to imagine.
          </div>
        </div>
      </section>

      <section className={home.stats} aria-label="Workspace overview">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <span className={home.statLabel}>
              {s.label}
              <s.icon size={15} />
            </span>
            <strong>{String(s.value).padStart(2, "0")}</strong>
            <span className={home.statHint}>
              Across your workspace
              <ArrowUpRight size={12} />
            </span>
          </Link>
        ))}
      </section>

      {!user.emailVerified && (
        <Banner
          tone="warning"
          action={
            <form action={resendVerificationAction}>
              <Button type="submit">Resend email</Button>
            </form>
          }
        >
          Verify {user.email} to keep your workspace connected.
        </Banner>
      )}

      <section aria-labelledby="recent-projects">
        <div className={home.sectionHead}>
          <div>
            <h2 id="recent-projects">
              Your projects<span>{projects.length}</span>
            </h2>
            <p>The stories you’re bringing to life.</p>
          </div>
          <Link href="/projects">
            View all projects
            <ArrowRight size={13} />
          </Link>
        </div>
        {recent.length ? (
          <ul className={home.projects}>
            {recent.map((p) => (
              <li key={p.id}>
                <ProjectCard project={p} />
              </li>
            ))}
          </ul>
        ) : (
          <div className={home.emptyProjects}>
            <span className={home.emptyIcon}>
              <Clapperboard size={25} strokeWidth={1.4} />
            </span>
            <div>
              <h3>A blank canvas. A world of possibilities.</h3>
              <p>
                {canCreate
                  ? "Your first production starts with a name and an idea."
                  : "Your crew’s projects will appear here when you’re added."}
              </p>
            </div>
            {canCreate && (
              <Link href="/projects/new">
                Create your first project
                <ArrowRight size={14} />
              </Link>
            )}
          </div>
        )}
      </section>

      <div className={home.bottomGrid}>
        <section className={home.panel} aria-labelledby="your-next-steps">
          <div className={home.panelHead}>
            <h2 id="your-next-steps">A little momentum</h2>
            <Sparkles size={15} />
          </div>
          <p className={home.panelSub}>
            {latest
              ? `Keep things moving on ${latest.title}.`
              : "A simple path from idea to action."}
          </p>
          <div className={home.steps}>
            {steps.map((s, i) => (
              <Link href={s.href} key={s.title}>
                <span className={home.stepIcon} data-tone={s.color}>
                  <s.icon size={17} strokeWidth={1.6} />
                </span>
                <span>
                  <strong>{s.title}</strong>
                  <small>{s.text}</small>
                </span>
                <span className={home.stepNumber}>0{i + 1}</span>
                <ArrowUpRight size={14} />
              </Link>
            ))}
          </div>
        </section>
        <section className={home.panel} aria-labelledby="up-next">
          <div className={home.panelHead}>
            <h2 id="up-next">
              On your radar<span>{openTasks.length}</span>
            </h2>
            <Link href="/tasks" aria-label="View all tasks">
              <ArrowUpRight size={16} />
            </Link>
          </div>
          <p className={home.panelSub}>
            The small things that move the big picture.
          </p>
          {openTasks.length ? (
            <ul className={home.taskList}>
              {openTasks.slice(0, 3).map((t) => (
                <li key={t.id}>
                  <Link href={`/projects/${t.projectId}/tasks`}>
                    <Circle size={15} />
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {t.projectTitle}
                        {t.dueDate ? ` · Due ${t.dueDate}` : ""}
                      </small>
                    </span>
                    <ArrowUpRight size={12} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className={home.allClear}>
              <span>
                <Check size={20} strokeWidth={1.6} />
              </span>
              <h3>A little breathing room.</h3>
              <p>You’re all caught up. Time to create something.</p>
              <Link href="/tasks">
                Go to your task board
                <ArrowRight size={12} />
              </Link>
            </div>
          )}
        </section>
      </div>
      <p className={home.footerNote}>
        MADE FOR THE MOMENTS BETWEEN “ACTION” AND “THAT’S A WRAP”.
      </p>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<Skeleton height={340} style={{ borderRadius: 16 }} />}>
      <HomeContent />
    </Suspense>
  );
}
