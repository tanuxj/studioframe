// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/forms/field";
import { Dialog } from "@/components/dialogs/dialog";
import { Table, TBody, TD, TH, THead, TR } from "@/components/tables/table";
import { Banner } from "@/components/feedback/banner";
import { EmptyState } from "@/components/feedback/empty-state";

afterEach(cleanup);

describe("Button", () => {
  it("defaults to type=button so it never submits a form by accident", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "button");
  });

  it("blocks clicks and reports busy while loading", async () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Saving</Button>);
    const btn = screen.getByRole("button", { name: "Saving" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("Field", () => {
  it("connects label, hint and control", () => {
    render(
      <Field label="Title" hint="Shown on exports">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Title");
    expect(input).toHaveAccessibleDescription("Shown on exports");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("shows the error instead of the hint and marks the control invalid", () => {
    render(
      <Field label="Title" hint="Shown on exports" error="Required">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Title");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Required");
    expect(screen.queryByText("Shown on exports")).toBeNull();
  });
});

describe("Dialog", () => {
  beforeAll(() => {
    // jsdom has no modal <dialog> support; emulate the two methods we use.
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
  });

  it("opens with its title as the accessible name and closes via the app's handler", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<Dialog open={false} onClose={onClose} title="Archive?" actions={<Button onClick={onClose}>Cancel</Button>} />);
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(<Dialog open onClose={onClose} title="Archive?" actions={<Button onClick={onClose}>Cancel</Button>} />);
    expect(screen.getByRole("dialog", { name: "Archive?" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Table", () => {
  it("is labelled and uses column headers", () => {
    render(
      <Table caption="Scenes">
        <THead>
          <TR>
            <TH>Scene</TH>
          </TR>
        </THead>
        <TBody>
          <TR selected>
            <TD>1</TD>
          </TR>
        </TBody>
      </Table>,
    );
    expect(screen.getByRole("table", { name: "Scenes" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Scene" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")[1]).toHaveAttribute("aria-selected", "true");
  });
});

describe("feedback", () => {
  it("announces errors as alerts and other tones as status", () => {
    render(
      <>
        <Banner tone="error">Could not save</Banner>
        <Banner>Autosave on</Banner>
      </>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save");
    expect(screen.getByRole("status")).toHaveTextContent("Autosave on");
  });

  it("empty state shows a title, optional text and one action", () => {
    render(<EmptyState title="No scenes yet" description="Start writing." action={<Button>New scene</Button>} />);
    expect(screen.getByRole("heading", { name: "No scenes yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New scene" })).toBeInTheDocument();
  });
});
