// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { icons, Icon } from "@/components/icons/icons";
import { GlobalNavView } from "@/components/navigation/global-nav";
import { SectionTabsView, StageRailView } from "@/components/navigation/stage-rail";
import { findActive, globalNav, projectStages, toolHref } from "@/components/navigation/nav-config";

afterEach(cleanup);

describe("icon set", () => {
  it("renders every icon as a decorative 24-grid svg unless given a title", () => {
    for (const name of Object.keys(icons) as Array<keyof typeof icons>) {
      const { container, unmount } = render(<Icon name={name} />);
      const svg = container.querySelector("svg")!;
      expect(svg, name).toHaveAttribute("viewBox", "0 0 24 24");
      expect(svg, name).toHaveAttribute("aria-hidden", "true");
      expect(svg.querySelectorAll("path,rect,circle").length, name).toBeGreaterThan(0);
      unmount();
    }
  });

  it("is labelled and exposed to assistive tech when a title is passed", () => {
    render(<Icon name="clapperboard" title="On set" />);
    expect(screen.getByRole("img", { name: "On set" })).toBeInTheDocument();
  });
});

describe("navigation config", () => {
  it("only references icons that exist and has unique keys", () => {
    const iconNames = new Set(Object.keys(icons));
    const globalKeys = globalNav.map((i) => i.key);
    expect(new Set(globalKeys).size).toBe(globalKeys.length);
    for (const i of globalNav) expect(iconNames.has(i.icon), i.key).toBe(true);
    for (const s of projectStages) {
      expect(iconNames.has(s.icon), s.key).toBe(true);
      for (const t of s.tools) expect(iconNames.has(t.icon), t.key).toBe(true);
    }
  });

  it("matches the spec's stages in order", () => {
    expect(projectStages.map((s) => s.label)).toEqual(["Overview", "Write", "Breakdown", "Visualize", "Plan", "Shoot", "Post", "Settings"]);
    expect(projectStages.find((s) => s.key === "write")!.tools.map((t) => t.label)).toEqual(["Development", "Screenplay", "AV Scripts", "Short-form", "Documents"]);
  });

  it("finds the most specific active tool", () => {
    const a = findActive("p1", "/projects/p1/screenplay/scene/4");
    expect(a?.stage.key).toBe("write");
    expect(a?.tool.key).toBe("screenplay");
    expect(findActive("p1", "/projects/p1")?.tool.key).toBe("overview");
    expect(findActive("p1", "/projects/other/screenplay")).toBeNull();
    expect(toolHref("p1", projectStages[0].tools[0])).toBe("/projects/p1");
  });
});

describe("GlobalNavView", () => {
  const items = globalNav.map((i) => (i.key === "home" || i.key === "projects" ? { ...i, available: true } : i));

  it("links available items, marks the current page, and disables unbuilt ones", () => {
    render(<GlobalNavView items={items} pathname="/projects/abc" />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Projects" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(within(nav).queryByRole("link", { name: /Calendar/ })).toBeNull();
    expect(within(nav).getByText(/Calendar/).closest("[aria-disabled]")).toHaveAttribute("aria-disabled", "true");
  });
});

describe("StageRailView", () => {
  const stages = projectStages.map((s) => ({ ...s, tools: s.tools.map((t) => ({ ...t, available: s.key === "write" })) }));

  it("shows one icon per stage, labelled, with the current stage marked", () => {
    render(<StageRailView projectId="p1" pathname="/projects/p1/screenplay" stages={stages} />);
    const rail = screen.getByRole("navigation", { name: "Project" });
    expect(within(rail).getByRole("link", { name: "Write" })).toHaveAttribute("href", "/projects/p1/development");
    // stages with nothing built are disabled, not links
    expect(within(rail).queryByRole("link", { name: /Breakdown/ })).toBeNull();
  });

  it("lists the tools of the current stage as section tabs and marks the current one", () => {
    render(<SectionTabsView projectId="p1" pathname="/projects/p1/screenplay" stages={stages} />);
    const tabs = screen.getByRole("navigation", { name: "Write sections" });
    expect(within(tabs).getByRole("link", { name: "Screenplay" })).toHaveAttribute("aria-current", "page");
    expect(within(tabs).getByRole("link", { name: "AV Scripts" })).toHaveAttribute("href", "/projects/p1/av-scripts");
    expect(within(tabs).queryByText("Storyboards")).toBeNull();
  });

  it("draws no tabs for a stage with a single tool", () => {
    const { container } = render(<SectionTabsView projectId="p1" pathname="/projects/p1/settings" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("links every stage, each to its first built tool", () => {
    render(<StageRailView projectId="p1" pathname="/projects/p1" />);
    const links = within(screen.getByRole("navigation", { name: "Project" })).queryAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/projects/p1", "/projects/p1/development", "/projects/p1/breakdown", "/projects/p1/storyboards", "/projects/p1/stripboard", "/projects/p1/call-sheets", "/projects/p1/post", "/projects/p1/settings"]);
  });
});
