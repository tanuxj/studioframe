import { notFound } from "next/navigation";
import { Icon, icons, type IconName } from "@/components/icons/icons";
import { GlobalNavView } from "@/components/navigation/global-nav";
import { StageRailView } from "@/components/navigation/stage-rail";
import { globalNav, projectStages } from "@/components/navigation/nav-config";
import { ProjectLayout } from "@/components/layout/app-shell";

// Development-only preview of the icon set and navigation states. Not available in production builds.
export default function ShellPreview() {
  if (process.env.NODE_ENV === "production") notFound();

  // Pretend a few modules are built so the active / expanded states are visible.
  const nav = globalNav.map((i) => (["home", "projects", "tasks"].includes(i.key) ? { ...i, available: true } : i));
  const stages = projectStages.map((s) => ({
    ...s,
    tools: s.tools.map((t) => ({ ...t, available: s.key === "write" || t.key === "overview" })),
  }));
  const names = Object.keys(icons) as IconName[];

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "var(--space-6) var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <h1>Icons and navigation (preview)</h1>

      <section aria-label="Icon set" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: "var(--space-4)", background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", padding: "var(--space-5)" }}>
        {names.map((n) => (
          <div key={n} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--space-2)", color: "var(--color-text)" }}>
            <Icon name={n} size={24} />
            <span style={{ fontSize: "var(--text-meta)", color: "var(--color-text-muted)" }}>{n}</span>
          </div>
        ))}
        <div style={{ gridColumn: "1 / -1", display: "flex", gap: "var(--space-4)", alignItems: "center", color: "var(--color-accent)" }}>
          <Icon name="clapperboard" size={16} />
          <Icon name="clapperboard" size={20} />
          <Icon name="clapperboard" size={24} />
          <span style={{ fontSize: "var(--text-meta)", color: "var(--color-text-muted)" }}>16 / 20 / 24, accent colour for active states</span>
        </div>
      </section>

      <section aria-label="Global navigation" style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", padding: "var(--space-3) var(--space-4)" }}>
        <GlobalNavView items={nav} pathname="/projects" />
      </section>

      <ProjectLayout rail={<StageRailView projectId="demo" pathname="/projects/demo/screenplay" stages={stages} />}>
        <div style={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: "var(--radius-lg)", padding: "var(--space-6)", minHeight: 280, color: "var(--color-text-muted)" }}>
          Work area. The rail stays quiet; only the stage you are in (Write) is expanded.
        </div>
      </ProjectLayout>
    </main>
  );
}
