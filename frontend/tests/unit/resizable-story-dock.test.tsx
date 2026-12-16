// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { ResizableStoryDock } from "@/modules/scripts/screenplay/ui/resizable-story-dock";

let resized: () => void;
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("resizable story dock", () => {
  it("remembers keyboard resizing, respects bounds and resets to the default width", () => {
    localStorage.setItem("studioframe.screenplay.story-tools-width", "380");
    const view = render(
      <ResizableStoryDock>
        <div>Story tools</div>
      </ResizableStoryDock>,
    );
    const handle = screen.getByRole("separator", {
      name: "Resize story tools",
    });
    expect(handle).toHaveAttribute("aria-valuenow", "380");
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle).toHaveAttribute("aria-valuenow", "396");
    expect(
      localStorage.getItem("studioframe.screenplay.story-tools-width"),
    ).toBe("396");
    fireEvent.keyDown(handle, { key: "ArrowRight", shiftKey: true });
    expect(handle).toHaveAttribute("aria-valuenow", "332");
    fireEvent.keyDown(handle, { key: "Home" });
    fireEvent.keyDown(handle, { key: "ArrowRight" });
    expect(handle).toHaveAttribute("aria-valuenow", "280");
    fireEvent.keyDown(handle, { key: "End" });
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle).toHaveAttribute("aria-valuenow", "560");
    fireEvent.doubleClick(handle);
    expect(handle).toHaveAttribute("aria-valuenow", "316");
    view.unmount();
    render(
      <ResizableStoryDock>
        <div>Reopened tools</div>
      </ResizableStoryDock>,
    );
    expect(screen.getByRole("separator")).toHaveAttribute(
      "aria-valuenow",
      "316",
    );
  });

  it("preserves writing space when the navigator is open and restores the preferred width as space returns", () => {
    localStorage.setItem("studioframe.screenplay.story-tools-width", "480");
    const view = render(
      <div>
        <div data-writing-navigator="" />
        <ResizableStoryDock>
          <div>Tools</div>
        </ResizableStoryDock>
      </div>,
    );
    const parent = view.container.firstElementChild!;
    const navigator = parent.firstElementChild!;
    Object.defineProperty(parent, "clientWidth", {
      configurable: true,
      value: 1000,
    });
    Object.defineProperty(navigator, "offsetWidth", {
      configurable: true,
      value: 230,
    });
    act(() => resized());
    expect(screen.getByRole("separator")).toHaveAttribute(
      "aria-valuemax",
      "280",
    );
    expect(screen.getByRole("separator")).toHaveAttribute(
      "aria-valuenow",
      "280",
    );
    expect(
      localStorage.getItem("studioframe.screenplay.story-tools-width"),
    ).toBe("480");
    Object.defineProperty(parent, "clientWidth", {
      configurable: true,
      value: 1600,
    });
    act(() => resized());
    expect(screen.getByRole("separator")).toHaveAttribute(
      "aria-valuenow",
      "480",
    );
  });

  it("stays usable if the browser blocks preference storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw Error("Storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("Storage blocked");
    });
    render(
      <ResizableStoryDock>
        <div>Tools</div>
      </ResizableStoryDock>,
    );
    const handle = screen.getByRole("separator");
    expect(handle).toHaveAttribute("aria-valuenow", "316");
    fireEvent.keyDown(handle, { key: "ArrowLeft" });
    expect(handle).toHaveAttribute("aria-valuenow", "332");
  });
});
