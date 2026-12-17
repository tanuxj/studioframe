// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/modules/projects/actions", () => ({
  createProjectAction: create,
  updateProjectAction: vi.fn(),
  archiveProjectAction: vi.fn(),
  restoreProjectAction: vi.fn(),
  deleteProjectAction: vi.fn(),
  setCoverAction: vi.fn(),
}));
import { ProjectForm } from "@/modules/projects/ui/forms";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("project creation validation", () => {
  it("retains selected type, status, optional fields and synopsis after a rejected date range", async () => {
    create.mockImplementation(async (_state, form: FormData) => ({
      error: "Check the dates.",
      fields: { endDate: "Choose an end date after the start." },
      values: Object.fromEntries(form.entries()),
    }));
    render(<ProjectForm />);
    await userEvent.type(screen.getByLabelText("Title"), "The quiet between");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "commercial");
    await userEvent.selectOptions(
      screen.getByLabelText("Status"),
      "pre_production",
    );
    expect(
      screen.getByText("Writing workspace: AV scripts"),
    ).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText("Production company"),
      "Northlight Studio",
    );
    fireEvent.click(screen.getByText("Add a synopsis"));
    await userEvent.type(
      screen.getByLabelText("Synopsis"),
      "A story about returning home.",
    );
    fireEvent.change(screen.getByLabelText("Start date"), {
      target: { value: "2027-01-10" },
    });
    fireEvent.change(screen.getByLabelText("End date"), {
      target: { value: "2027-01-01" },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Create project" }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("End date")).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
    expect(screen.getByLabelText("Title")).toHaveValue("The quiet between");
    expect(screen.getByLabelText("Type")).toHaveValue("commercial");
    expect(screen.getByLabelText("Status")).toHaveValue("pre_production");
    expect(screen.getByLabelText("Production company")).toHaveValue(
      "Northlight Studio",
    );
    expect(screen.getByLabelText("Synopsis")).toHaveValue(
      "A story about returning home.",
    );
    expect(screen.getByLabelText("End date")).toHaveFocus();
    const submitted = create.mock.calls[0][1] as FormData;
    expect(submitted.get("type")).toBe("commercial");
    expect(submitted.get("synopsis")).toBe("A story about returning home.");
  });
});
