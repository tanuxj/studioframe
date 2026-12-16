// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { Menu, menuLabel, type MenuEntry } from "@/components/ui/menu";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

const entries: MenuEntry[] = [
  menuLabel("Production"),
  { kind: "item", label: "Overview", href: "/overview" },
  { kind: "item", label: "Unavailable", disabled: true },
  { kind: "item", label: "Locations", href: "/locations" },
];

describe("Menu", () => {
  it("escapes a clipped parent and still handles selection and outside clicks", async () => {
    const select = vi.fn();
    const { container } = render(
      <div style={{ overflow: "hidden" }}>
        <Menu
          label="Modules"
          trigger="Write"
          entries={[{ kind: "item", label: "Select module", onSelect: select }]}
        />
      </div>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Modules" }));
    const popup = screen.getByRole("menu");
    expect(popup.parentElement).toBe(document.body);
    expect(container).not.toContainElement(popup);
    await user.click(screen.getByRole("menuitem", { name: "Select module" }));
    expect(select).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Modules" }));
    await user.click(document.body);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("opens from the keyboard, skips disabled entries and restores focus on Escape", async () => {
    render(<Menu label="Modules" trigger="Write" entries={entries} />);
    const user = userEvent.setup();
    const trigger = screen.getByRole("button", { name: "Modules" });
    trigger.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Overview" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Locations" })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("menuitem", { name: "Overview" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Locations" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("menuitem", { name: "Locations" })).toHaveFocus();
  });

  it("returns Tab navigation to the trigger's place in the page", async () => {
    render(
      <>
        <Menu label="Modules" trigger="Write" entries={entries} />
        <button>Next control</button>
      </>,
    );
    const user = userEvent.setup();
    screen.getByRole("button", { name: "Modules" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menuitem", { name: "Overview" })).toHaveFocus();
    await user.tab();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: "Next control" })).toHaveFocus();
  });

  it("keeps a modal's menu inside its native dialog so it remains interactive", async () => {
    const select = vi.fn();
    render(
      <dialog open aria-label="Characters">
        <Menu
          label="Character actions"
          trigger="More"
          entries={[{ kind: "item", label: "Rename", onSelect: select }]}
        />
      </dialog>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Character actions" }));
    expect(screen.getByRole("menu").parentElement).toBe(
      screen.getByRole("dialog"),
    );
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    expect(select).toHaveBeenCalledOnce();
  });
});
