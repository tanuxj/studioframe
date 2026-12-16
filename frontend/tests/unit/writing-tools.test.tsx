// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import type { BreakdownView } from "@/modules/breakdown/service";
import { WritingScene } from "@/modules/scripts/screenplay/ui/writing-scene";
import { WritingCharacters } from "@/modules/scripts/screenplay/ui/writing-characters";
import { WritingElements } from "@/modules/scripts/screenplay/ui/writing-elements";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  accept: vi.fn(),
  updateItem: vi.fn(),
  removeItem: vi.fn(),
}));
vi.mock("@/modules/breakdown/ui/breakdown-api", () => ({
  breakdownApi: () => api,
}));

const doc: ScreenplayDoc = {
  titlePage: {},
  blocks: [
    { id: "scene-1", type: "scene_heading", text: "INT. ROOM - DAY" },
    { id: "action-1", type: "action", text: "A CAR waits outside." },
    { id: "cue-1", type: "character", text: "MARA" },
    { id: "dialogue-1", type: "dialogue", text: "We should go." },
    { id: "scene-2", type: "scene_heading", text: "EXT. GARDEN - NIGHT" },
    { id: "action-2", type: "action", text: "A light in the distance." },
  ],
  workspace: {
    scenes: { "scene-1": { beat: "The invitation" } },
    characters: { MARA: { id: "stable-mara", role: "Protagonist" } },
  },
};
const empty: BreakdownView = {
  scriptId: "script",
  scriptTitle: "Review",
  scenes: [],
  items: [],
  elements: [],
  impact: { changed: [], orphaned: [] },
};
const element = {
  id: "element-1",
  name: "Brass key",
  category: "props",
  department: "Props",
  status: "needed",
  notes: null,
  sceneCount: 1,
};
const item = {
  id: "item-1",
  elementId: element.id,
  sceneBlockId: "scene-1",
  quantity: 1,
  notes: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  api.get.mockResolvedValue(empty);
  api.accept.mockResolvedValue({ added: 1, elementsCreated: 1 });
});
afterEach(cleanup);

describe("story tools", () => {
  it("applies scene edits to the latest draft without overwriting recent typing or other notes", () => {
    let current = {
      ...doc,
      blocks: doc.blocks.map((block) =>
        block.id === "action-1"
          ? { ...block, text: "A CAR waits outside. Latest typing." }
          : block,
      ),
    };
    render(
      <WritingScene
        doc={doc}
        sceneId="scene-1"
        editable
        onChange={(update) => {
          const next = update(current);
          if (!next) return false;
          current = next;
          return true;
        }}
        onCharacter={vi.fn()}
        onElements={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Synopsis"), {
      target: { value: "The invitation changes everything." },
    });
    expect(
      current.blocks.find((block) => block.id === "action-1")?.text,
    ).toContain("Latest typing.");
    expect(current.workspace?.scenes?.["scene-1"]).toMatchObject({
      beat: "The invitation",
      synopsis: "The invitation changes everything.",
    });
  });

  it("updates an existing character using its stable identity and preserves the screenplay", () => {
    let current = doc;
    render(
      <WritingCharacters
        doc={doc}
        sceneId="scene-1"
        character="MARA"
        editable
        onChange={(update) => {
          const next = update(current);
          if (!next) return false;
          current = next;
          return true;
        }}
        onSelect={vi.fn()}
        onJump={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Character description"), {
      target: { value: "An archivist looking for home." },
    });
    expect(current.workspace?.characters?.MARA).toMatchObject({
      id: "stable-mara",
      role: "Protagonist",
      description: "An archivist looking for home.",
    });
    expect(current.blocks).toBe(doc.blocks);
  });

  it("keeps character editing disabled for viewers", () => {
    render(
      <WritingCharacters
        doc={doc}
        sceneId="scene-1"
        character="MARA"
        editable={false}
        onChange={vi.fn()}
        onSelect={vi.fn()}
        onJump={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Character description")).toBeDisabled();
    expect(screen.getByLabelText("Story role")).toBeDisabled();
    expect(screen.queryByText("Add character")).toBeNull();
  });

  it("blocks production changes if the latest screenplay cannot be saved", async () => {
    render(
      <WritingElements
        doc={doc}
        sceneId="scene-1"
        projectId="project"
        scriptId="script"
        editable
        saveFirst={async () => false}
      />,
    );
    await screen.findByLabelText("Element name");
    fireEvent.change(screen.getByLabelText("Element name"), {
      target: { value: "Brass key" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Add to scene" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Save your latest script changes",
    );
    expect(api.accept).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Element name")).toHaveValue("Brass key");
  });

  it("saves first, adds an element to the selected scene and reloads the stored breakdown", async () => {
    const save = vi.fn(async () => true);
    api.get
      .mockResolvedValueOnce(empty)
      .mockResolvedValue({ ...empty, elements: [element], items: [item] });
    render(
      <WritingElements
        doc={doc}
        sceneId="scene-1"
        projectId="project"
        scriptId="script"
        editable
        saveFirst={save}
      />,
    );
    await screen.findByLabelText("Element name");
    fireEvent.change(screen.getByLabelText("Element name"), {
      target: { value: "Brass key" },
    });
    await userEvent.click(screen.getByRole("button", { name: "Add to scene" }));
    await screen.findByLabelText("Quantity of Brass key");
    expect(save).toHaveBeenCalledOnce();
    expect(save.mock.invocationCallOrder[0]).toBeLessThan(
      api.accept.mock.invocationCallOrder[0],
    );
    expect(api.accept).toHaveBeenCalledWith([
      { sceneBlockId: "scene-1", category: "props", name: "Brass key" },
    ]);
    expect(screen.getByLabelText("Element name")).toHaveValue("");
  });

  it("keeps elements scoped to the scene and respects production view access", async () => {
    api.get.mockResolvedValue({ ...empty, elements: [element], items: [item] });
    const props = {
      doc,
      projectId: "project",
      scriptId: "script",
      editable: false,
      saveFirst: async () => true,
    };
    const view = render(<WritingElements {...props} sceneId="scene-1" />);
    expect(
      await screen.findByLabelText("Quantity of Brass key"),
    ).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: /Remove Brass key/ }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: "Add to scene" })).toBeNull();
    view.rerender(<WritingElements {...props} sceneId="scene-2" />);
    await waitFor(() =>
      expect(screen.queryByLabelText("Quantity of Brass key")).toBeNull(),
    );
    expect(screen.getByText(/No elements added yet/)).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledOnce();
  });
});
