// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { CalendarBoard } from "@/modules/calendar/ui/calendar-board";
import * as client from "@/lib/api-client";
import type { TaskView } from "@/modules/tasks/service";

const initial = {
  from: "2026-11-30",
  to: "2027-01-10",
  events: [],
  truncated: false,
};
const project = { id: "project-with-no-events", title: "The quiet between" };
const task: TaskView = {
  id: "task-one",
  title: "Review shot list",
  dueDate: "2026-12-18",
  priority: "normal",
  status: "todo",
  assignees: [],
  description: null,
  department: null,
  scriptId: null,
  anchorId: null,
  groupId: null,
  excerpt: null,
  createdById: "director",
  createdByName: "Director",
  completedAt: null,
  createdAt: new Date(),
  access: "full",
};
const props = {
  today: "2026-12-16",
  initial,
  projects: [project],
  people: [{ userId: "director", name: "Director" }],
  canCreate: true,
  userId: "director",
};
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("calendar quick task creation", () => {
  it("creates a task from an empty day using its date and a project with no calendar events", async () => {
    const save = vi.spyOn(client, "api").mockResolvedValue(task);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: true,
          json: async () => ({
            data: {
              ...initial,
              events: [
                {
                  id: "task-task-one",
                  type: "task",
                  date: task.dueDate,
                  title: task.title,
                  projectId: project.id,
                  projectTitle: project.title,
                  href: `/projects/${project.id}/tasks`,
                  detail: null,
                  mine: false,
                },
              ],
            },
          }),
        }),
    );
    render(<CalendarBoard {...props} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Add task on Fri, 18 Dec 2026" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Add a task" });
    expect(within(dialog).getByLabelText("Due date")).toHaveValue("2026-12-18");
    expect(within(dialog).getByLabelText("Project")).toHaveValue(project.id);
    await userEvent.type(
      within(dialog).getByLabelText("Task title"),
      "Review shot list",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Create task" }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(save).toHaveBeenCalledWith(
      "POST",
      `/projects/${project.id}/tasks`,
      expect.objectContaining({ title: task.title, dueDate: "2026-12-18" }),
    );
    expect(
      await screen.findByRole("link", { name: /Review shot list/ }),
    ).toHaveAttribute("href", `/projects/${project.id}/tasks`);
  });
  it("keeps the draft after a failed save and blocks duplicate submissions while saving", async () => {
    const save = vi
      .spyOn(client, "api")
      .mockRejectedValueOnce(
        new client.ApiError("Network error. Try again.", 0),
      );
    render(<CalendarBoard {...props} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Add task on Fri, 18 Dec 2026" }),
    );
    await userEvent.type(
      screen.getByLabelText("Task title"),
      "Review shot list",
    );
    await userEvent.click(screen.getByRole("button", { name: "Create task" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
    expect(screen.getByLabelText("Task title")).toHaveValue("Review shot list");
    save.mockImplementationOnce(() => new Promise(() => {}));
    const form = screen.getByLabelText("Task title").closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Create task" }),
      ).toBeDisabled(),
    );
    expect(save).toHaveBeenCalledTimes(2);
  });
  it("keeps read-only calendars free of creation actions, including background clicks", () => {
    render(<CalendarBoard {...props} canCreate={false} />);
    expect(
      screen.queryByRole("button", { name: "New task" }),
    ).not.toBeInTheDocument();
    expect(screen.queryAllByTestId("calendar-add-task")).toHaveLength(0);
    fireEvent.click(document.querySelector('[data-date="2026-12-18"]')!);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
