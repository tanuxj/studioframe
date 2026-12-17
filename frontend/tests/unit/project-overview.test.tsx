// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import {
  ProgressStrip,
  UpcomingShootDays,
  MyTasks,
  ProjectDetails,
} from "@/modules/projects/ui/overview";
import { ProductionWorkflow } from "@/modules/projects/ui/production-workflow";
import { ActivityTimeline } from "@/modules/projects/ui/project-activity";
import type { ProjectReport } from "@/modules/reports/service";
import type { CallSheetSummary } from "@/modules/callsheets/service";
import type { ProjectView } from "@/modules/projects/service";

afterEach(cleanup);
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
const report: ProjectReport = {
  projectTitle: "The quiet between",
  generatedAt: new Date("2026-12-17T12:00:00Z"),
  schedule: {
    scenesScheduled: 2,
    scenesTotal: 5,
    shootDays: 1,
    publishedCallSheets: 0,
    draftCallSheets: 1,
  },
  shooting: {
    scenesLogged: 1,
    scenesShot: 1,
    scenesPartial: 0,
    scenesSkipped: 0,
  },
  tasks: { todo: 3, inProgress: 1, done: 2, overdue: 1 },
  budget: null,
  post: null,
  team: null,
};
const sheet: CallSheetSummary = {
  id: "sheet-1",
  dayId: "day-1",
  title: "The lighthouse",
  shootDate: "2099-12-18",
  dayNumber: 1,
  generalCall: "07:00",
  status: "published",
  version: 1,
  outdated: false,
  publishedAt: new Date(),
  counts: { sent: 5, viewed: 4, acknowledged: 3 },
  locations: ["Old lighthouse"],
};

describe("project overview data and navigation", () => {
  it("retains the report counts, progress, overdue context, and metric destinations", () => {
    render(<ProgressStrip projectId="project" report={report} />);
    const metrics = screen.getAllByRole("progressbar");
    expect(metrics.map((m) => m.getAttribute("aria-valuenow"))).toEqual([
      "40",
      "50",
      "33",
    ]);
    expect(screen.getByText("1 overdue")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Scenes scheduled/ }),
    ).toHaveAttribute("href", "/projects/project/schedule");
    expect(screen.getByRole("link", { name: /Scenes logged/ })).toHaveAttribute(
      "href",
      "/projects/project/on-set",
    );
    expect(
      screen.getByRole("link", { name: /Tasks completed/ }),
    ).toHaveAttribute("href", "/projects/project/tasks");
  });
  it("uses honest zero states and leaves inaccessible metrics and panels out", () => {
    const { rerender, container } = render(
      <ProgressStrip
        projectId="project"
        report={{
          ...report,
          schedule: null,
          shooting: null,
          tasks: { todo: 0, inProgress: 0, done: 0, overdue: 0 },
        }}
      />,
    );
    expect(screen.getByText("No tasks yet")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(screen.queryByText("Scenes scheduled")).not.toBeInTheDocument();
    rerender(
      <>
        <ProgressStrip projectId="project" report={null} />
        <UpcomingShootDays projectId="project" sheets={null} />
        <MyTasks projectId="project" tasks={null} />
      </>,
    );
    expect(container).toBeEmptyDOMElement();
  });
  it("preserves the six workflow destinations and derives only the current stage from status", () => {
    const { rerender } = render(
      <ProductionWorkflow
        projectId="project"
        writingPath="/av-scripts"
        status="production"
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/projects/project/av-scripts",
      "/projects/project/breakdown",
      "/projects/project/storyboards",
      "/projects/project/stripboard",
      "/projects/project/call-sheets",
      "/projects/project/post",
    ]);
    expect(screen.getByRole("link", { name: /Shoot/ })).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(links.filter((l) => l.hasAttribute("aria-current"))).toHaveLength(1);
    rerender(
      <ProductionWorkflow
        projectId="project"
        writingPath="/short-form"
        status="on_hold"
      />,
    );
    expect(document.querySelector('[aria-current="step"]')).toBeNull();
    expect(screen.getByRole("link", { name: "Write" })).toHaveAttribute(
      "href",
      "/projects/project/short-form",
    );
  });
  it("keeps call-sheet links, call time, locations and acknowledgments, excluding past dates", () => {
    render(
      <UpcomingShootDays
        projectId="project"
        sheets={[
          sheet,
          { ...sheet, id: "old", title: "Old day", shootDate: "2000-01-01" },
        ]}
      />,
    );
    expect(
      screen.getByRole("link", { name: /Day 1.*The lighthouse/ }),
    ).toHaveAttribute("href", "/projects/project/call-sheets/sheet-1");
    expect(
      screen.getByText(/Call 07:00.*Old lighthouse.*3\/5 acknowledged/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Old day")).not.toBeInTheDocument();
  });
  it("does not claim that a scheduled project has no shoot days when call sheets are absent", () => {
    const { rerender } = render(
      <UpcomingShootDays projectId="project" sheets={[]} scheduledDays={3} />,
    );
    expect(
      screen.getByText("No upcoming call sheets yet."),
    ).toBeInTheDocument();
    rerender(
      <UpcomingShootDays projectId="project" sheets={[]} scheduledDays={0} />,
    );
    expect(
      screen.getByText("No shoot days scheduled yet."),
    ).toBeInTheDocument();
  });
  it("keeps all project facts, full story text and edit visibility inside mobile details", async () => {
    const project: ProjectView = {
      id: "project",
      title: "The quiet between",
      type: "short_film",
      status: "development",
      genre: "Drama",
      format: "Digital",
      platform: "Cinema",
      productionCompany: "Northlight",
      clientBrand: "Harbor",
      startDate: "2026-12-17",
      endDate: "2026-12-20",
      logline: "A story of returning.",
      synopsis: "The complete story brief.",
      coverAssetId: null,
      archived: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const { rerender } = render(
      <ProjectDetails project={project} workspaceLabel="Screenplay" />,
    );
    const toggle = screen.getByRole("button", { name: "Show project details" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(toggle);
    expect(
      screen.getByRole("button", { name: "Hide project details" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Northlight")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open Development" }),
    ).toHaveAttribute("href", "/projects/project/development");
    fireEvent.click(screen.getByText("More project details"));
    expect(screen.getByText("The complete story brief.")).toBeVisible();
    rerender(
      <ProjectDetails
        project={{ ...project, archived: true }}
        workspaceLabel="Screenplay"
      />,
    );
    expect(
      screen.queryByRole("link", { name: "Edit" }),
    ).not.toBeInTheDocument();
  });
});

describe("compact project activity", () => {
  const now = "2026-12-17T12:00:00Z";
  const activity = Array.from({ length: 9 }, (_, i) => ({
    id: String(i),
    action: "task.created",
    actorName: i ? "Alex Morgan" : null,
    metadata: { title: `Task ${i}` },
    createdAt: new Date(Date.parse(now) - (i + 1) * 60000),
  }));
  it("shows six recent events, with the complete available feed accessible in a grouped dialog", async () => {
    render(<ActivityTimeline activity={activity} now={now} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByText("Someone")).toBeInTheDocument();
    expect(screen.getByText("1m ago")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View all" }));
    const dialog = screen.getByRole("dialog", { name: "Project activity" });
    expect(within(dialog).getAllByRole("listitem")).toHaveLength(9);
    expect(within(dialog).getByText("17 December 2026")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("handles empty activity without adding a history action", () => {
    render(<ActivityTimeline activity={[]} now={now} />);
    expect(
      screen.getByText("Project updates will appear here."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "View all" }),
    ).not.toBeInTheDocument();
  });
});
