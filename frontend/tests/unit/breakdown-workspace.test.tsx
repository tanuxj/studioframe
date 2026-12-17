// @vitest-environment jsdom
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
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
import { BreakdownWorkspace } from "@/modules/breakdown/ui/breakdown-workspace";
import { SceneNavigator } from "@/modules/breakdown/ui/scene-navigator";
import * as client from "@/modules/breakdown/ui/breakdown-api";
import type { BreakdownView, ElementView } from "@/modules/breakdown/service";
import type { Suggestion } from "@/modules/breakdown/suggest";

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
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
});
const element: ElementView = {
  id: "umbrella",
  name: "Red umbrella",
  category: "props",
  department: "Props",
  status: "needed",
  notes: "A weathered red umbrella",
  sceneCount: 1,
};
const initial = (): BreakdownView => ({
  scriptId: "script",
  scriptTitle: "The quiet between",
  scenes: [
    {
      blockId: "scene1",
      index: 1,
      number: null,
      heading: "INT. DINER - DAY",
      setting: "INT",
      location: "DINER",
      time: "DAY",
      page: 1,
      status: "not_started",
      notes: null,
      itemCount: 1,
    },
    {
      blockId: "scene2",
      index: 2,
      number: "2A",
      heading: "EXT. HARBOR - NIGHT",
      setting: "EXT",
      location: "HARBOR",
      time: "NIGHT",
      page: 2,
      status: "in_progress",
      notes: "A quiet night exterior",
      itemCount: 0,
    },
  ],
  elements: [element],
  items: [
    {
      id: "item1",
      sceneBlockId: "scene1",
      elementId: element.id,
      quantity: 1,
      notes: "Carried by Mara",
    },
  ],
  impact: { changed: [], orphaned: [] },
});
const suggestions: Suggestion[] = [
  {
    sceneBlockId: "scene1",
    category: "cast",
    name: "Mara",
    reason: "Speaks in the scene",
  },
];
let server: BreakdownView, api: ReturnType<typeof client.breakdownApi>;
beforeEach(() => {
  server = initial();
  api = {
    get: vi.fn(async () => structuredClone(server)),
    suggestions: vi.fn(async () => []),
    accept: vi.fn(async () => ({ added: 1, elementsCreated: 1 })),
    createElement: vi.fn(async (input) => ({
      ...element,
      id: "new",
      name: input.name,
      category: input.category,
    })),
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    updateElement: vi.fn(),
    mergeElements: vi.fn(),
    bulkElements: vi.fn(),
    deleteElement: vi.fn(),
    setScene: vi.fn(async (id, patch) => {
      const scene = server.scenes.find((s) => s.blockId === id)!;
      Object.assign(scene, patch);
      return { status: scene.status, notes: scene.notes };
    }),
    resolve: vi.fn(),
  };
  vi.spyOn(client, "breakdownApi").mockReturnValue(api);
});
function setup(props: Partial<Parameters<typeof BreakdownWorkspace>[0]> = {}) {
  return render(
    <BreakdownWorkspace
      projectId="project"
      projectTitle="Northlight"
      scriptId="script"
      initial={server}
      initialSuggestions={suggestions}
      canEdit
      archived={false}
      {...props}
    />,
  );
}
const panel = () => within(screen.getByTestId("scene-panel"));

describe("breakdown workspace interactions", () => {
  it("removes only the scene association while retaining the catalogue element", async () => {
    vi.mocked(api.removeItem).mockImplementation(async (id) => {
      server.items = server.items.filter((item) => item.id !== id);
    });
    setup();
    await userEvent.click(
      panel().getByRole("button", { name: "Actions for Red umbrella" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Remove from scene" }),
    );
    await waitFor(() =>
      expect(
        panel().queryByRole("button", { name: "Red umbrella" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.removeItem).toHaveBeenCalledExactlyOnceWith("item1");
    expect(api.deleteElement).not.toHaveBeenCalled();
    expect(server.elements).toHaveLength(1);
  });
  it("batches explicit whole-script suggestion acceptance within the existing API limit", async () => {
    const many: Suggestion[] = Array.from({ length: 601 }, (_, index) => ({
      sceneBlockId: "scene2",
      category: "cast",
      name: `Character ${index}`,
      reason: "Named in action",
    }));
    setup({ initialSuggestions: many });
    expect(api.accept).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Breakdown actions" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Add cast & locations across script (601)",
      }),
    );
    await waitFor(() => expect(api.accept).toHaveBeenCalledTimes(2));
    expect(
      vi.mocked(api.accept).mock.calls.map(([items]) => items.length),
    ).toEqual([500, 101]);
  });
  it("switches and searches scenes locally without extra API requests, preserving selection through the catalogue", async () => {
    setup();
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Scene 2A: EXT. HARBOR - NIGHT" }),
    );
    expect(
      panel().getByRole("heading", { name: "EXT. HARBOR - NIGHT" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Element catalogue/ }));
    await user.type(
      screen.getByRole("textbox", { name: "Search" }),
      "umbrella",
    );
    await user.click(screen.getByRole("button", { name: "Back to scene 2A" }));
    expect(
      panel().getByRole("heading", { name: "EXT. HARBOR - NIGHT" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Element catalogue/ }));
    expect(screen.getByRole("textbox", { name: "Search" })).toHaveValue(
      "umbrella",
    );
    expect(api.get).not.toHaveBeenCalled();
    expect(api.suggestions).not.toHaveBeenCalled();
  });
  it("saves the selected scene's status without changing another scene", async () => {
    setup();
    await userEvent.selectOptions(
      panel().getByRole("combobox", { name: "Scene status" }),
      "done",
    );
    await waitFor(() =>
      expect(api.setScene).toHaveBeenCalledExactlyOnceWith("scene1", {
        status: "done",
      }),
    );
    await waitFor(() =>
      expect(
        panel().getByRole("combobox", { name: "Scene status" }),
      ).toHaveValue("done"),
    );
    expect(server.scenes[1].status).toBe("in_progress");
  });
  it("reuses catalogue elements and prevents adding the same element twice to a scene", async () => {
    setup();
    await userEvent.click(panel().getByRole("button", { name: "Add element" }));
    const composer = screen.getByRole("form", { name: "Add an element" });
    await userEvent.type(
      within(composer).getByLabelText("Element name"),
      "  RED umbrella",
    );
    expect(
      within(composer).getByRole("button", { name: "Add" }),
    ).toBeDisabled();
    expect(within(composer).getByRole("status")).toHaveTextContent(
      "Already added",
    );
    expect(api.createElement).not.toHaveBeenCalled();
  });
  it("keeps the inline draft after failure and blocks duplicate submissions", async () => {
    vi.mocked(api.createElement).mockRejectedValueOnce(
      new client.ApiError("Could not save the element.", 0),
    );
    setup();
    await userEvent.click(panel().getByRole("button", { name: "Add element" }));
    const composer = screen.getByRole("form", { name: "Add an element" });
    await userEvent.type(
      within(composer).getByLabelText("Element name"),
      "Blue cup",
    );
    await userEvent.click(
      within(composer).getByRole("button", { name: "Add" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not save the element.",
    );
    expect(within(composer).getByLabelText("Element name")).toHaveValue(
      "Blue cup",
    );
    vi.mocked(api.createElement).mockImplementationOnce(
      () => new Promise(() => {}),
    );
    fireEvent.submit(composer);
    fireEvent.submit(composer);
    expect(api.createElement).toHaveBeenCalledTimes(2);
  });
  it("accepts suggestions only after approval, and dismisses without mutating the backend", async () => {
    setup();
    expect(api.accept).not.toHaveBeenCalled();
    await userEvent.click(
      panel().getByRole("button", { name: "Dismiss suggestion Mara" }),
    );
    expect(
      panel().queryByRole("button", { name: "Add suggestion Mara" }),
    ).not.toBeInTheDocument();
    expect(api.accept).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole("button", { name: "Breakdown actions" }),
    );
    await userEvent.click(
      screen.getByRole("menuitem", {
        name: "Review dismissed suggestions (1)",
      }),
    );
    await userEvent.click(
      panel().getByRole("button", { name: "Add suggestion Mara" }),
    );
    await waitFor(() =>
      expect(api.accept).toHaveBeenCalledExactlyOnceWith([
        { sceneBlockId: "scene1", category: "cast", name: "Mara" },
      ]),
    );
  });
  it("keeps a failed notes draft associated with its scene and allows retrying", async () => {
    vi.mocked(api.setScene).mockRejectedValue(
      new client.ApiError("Notes could not be saved.", 0),
    );
    setup();
    fireEvent.click(panel().getByText("Production notes", { exact: true }));
    const notes = panel().getByRole("textbox", {
      name: "Scene production notes",
    });
    await userEvent.type(notes, "Quiet generator near the pier.");
    fireEvent.blur(notes);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Notes could not be saved.",
    );
    expect(notes).toHaveValue("Quiet generator near the pier.");
    await userEvent.click(
      screen.getByRole("button", { name: "Scene 2A: EXT. HARBOR - NIGHT" }),
    );
    expect(
      panel().getByRole("textbox", { name: "Scene production notes" }),
    ).toHaveValue("A quiet night exterior");
    await userEvent.click(
      screen.getByRole("button", { name: "Scene 1: INT. DINER - DAY" }),
    );
    expect(
      panel().getByRole("textbox", { name: "Scene production notes" }),
    ).toHaveValue("Quiet generator near the pier.");
    vi.mocked(api.setScene).mockImplementation(async (id, patch) => {
      Object.assign(server.scenes.find((s) => s.blockId === id)!, patch);
      return { status: "not_started", notes: patch.notes ?? null };
    });
    await userEvent.click(panel().getByRole("button", { name: "Save notes" }));
    await waitFor(() =>
      expect(
        panel().getByRole("button", { name: "Save notes" }),
      ).toBeDisabled(),
    );
    expect(server.scenes[0].notes).toBe("Quiet generator near the pier.");
    expect(server.scenes[1].notes).toBe("A quiet night exterior");
  });
  it("keeps change detection collapsed and reconciles only through an explicit action", async () => {
    server.impact.changed = [
      {
        sceneBlockId: "scene1",
        was: "INT. OLD DINER - DAY",
        now: "INT. DINER - DAY",
        itemCount: 1,
      },
    ];
    setup();
    expect(api.resolve).not.toHaveBeenCalled();
    expect(
      screen.getByText("Screenplay changes detected").closest("details"),
    ).not.toHaveAttribute("open");
    fireEvent.click(screen.getByText("Screenplay changes detected"));
    await userEvent.click(screen.getByRole("button", { name: "Keep items" }));
    expect(api.resolve).toHaveBeenCalledExactlyOnceWith({
      action: "confirm",
      sceneBlockId: "scene1",
    });
    expect(api.removeItem).not.toHaveBeenCalled();
  });
  it.each([
    { canEdit: false, archived: false },
    { canEdit: true, archived: true },
  ])("keeps restricted workspaces read-only: %s", (flags) => {
    setup(flags);
    expect(
      panel().queryByRole("button", { name: "Add element" }),
    ).not.toBeInTheDocument();
    expect(
      panel().getByRole("combobox", { name: "Scene status" }),
    ).toBeDisabled();
    expect(
      panel().queryByRole("button", { name: /Add suggestion/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(panel().getByText("Production notes", { exact: true }));
    expect(
      panel().getByRole("textbox", { name: "Scene production notes" }),
    ).toBeDisabled();
  });
});

describe("long scene navigator", () => {
  it("supports searching, status filtering and keyboard selection across 120 scenes", async () => {
    const scenes = Array.from({ length: 120 }, (_, i) => ({
      ...initial().scenes[0],
      blockId: `s${i}`,
      index: i + 1,
      heading: `INT. LOCATION ${i + 1} - DAY`,
      status: i % 2 ? "done" : "not_started",
    }));
    const select = vi.fn();
    const { rerender } = render(
      <SceneNavigator
        scenes={scenes}
        selectedId="s0"
        search=""
        status=""
        onSearch={vi.fn()}
        onStatus={vi.fn()}
        onSelect={select}
      />,
    );
    const first = screen.getByRole("button", {
      name: "Scene 1: INT. LOCATION 1 - DAY",
    });
    fireEvent.keyDown(first, { key: "End" });
    expect(select).toHaveBeenCalledWith("s119");
    rerender(
      <SceneNavigator
        scenes={scenes}
        selectedId="s119"
        search="LOCATION 12"
        status="done"
        onSearch={vi.fn()}
        onStatus={vi.fn()}
        onSelect={select}
      />,
    );
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(
      screen.getByRole("button", {
        name: "Scene 120: INT. LOCATION 120 - DAY",
      }),
    ).toHaveAttribute("aria-current", "true");
  });
});
