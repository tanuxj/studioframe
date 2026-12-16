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
  act,
  cleanup,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import { useScriptDocument } from "@/modules/scripts/ui/use-script-document";
import { PlatformCopyDialog } from "@/modules/scripts/short-form/ui/platform-copy-dialog";
import {
  duplicateScene,
  reorderScene,
} from "@/modules/scripts/short-form/ui/scene-operations";
import {
  validateShortForm,
  type ShortDoc,
} from "@/modules/scripts/short-form/model";
import {
  ApiError,
  scriptApi,
} from "@/modules/scripts/screenplay/ui/script-api";

const doc: ShortDoc = {
  meta: {
    platform: "tiktok",
    aspect: "9:16",
    targetSeconds: 30,
    creator: "Maya",
    caption: "Keep this caption",
  },
  beats: [
    {
      id: "hook",
      section: "hook",
      seconds: 3,
      spoken: "A reason to watch",
      visual: "Close on hands",
      onScreen: "Keep watching",
      notes: "Hold frame",
    },
    {
      id: "body",
      section: "body",
      seconds: 20,
      spoken: "The idea",
      visual: "Overhead",
      onScreen: "One idea",
      notes: "Product facing camera",
    },
    {
      id: "cta",
      section: "cta",
      seconds: 7,
      spoken: "The next step",
      visual: "Wide",
      onScreen: "Start here",
      notes: "",
    },
  ],
};
const options = {
  scriptId: "short",
  initial: { title: "One small change", version: 1, locked: false, doc },
  parse: validateShortForm,
  canEdit: true,
  archived: false,
};
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
beforeEach(() =>
  vi
    .spyOn(scriptApi, "save")
    .mockResolvedValue({ version: 2, changed: true, updatedAt: new Date() }),
);
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("short-form working draft integrity", () => {
  it("queues a named version behind an active autosave and captures the latest scene edits", async () => {
    vi.useFakeTimers();
    let finish: (value: {
      version: number;
      changed: boolean;
      updatedAt: Date;
    }) => void = () => {};
    vi.mocked(scriptApi.save)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce({
        version: 3,
        changed: true,
        updatedAt: new Date(),
      });
    const { result } = renderHook(() => useScriptDocument(options));
    act(() =>
      result.current.update((current) => ({
        ...current,
        meta: { ...current.meta, music: "Soft percussion" },
      })),
    );
    let first: Promise<boolean>, manual: Promise<boolean>;
    await act(async () => {
      first = result.current.flushNow();
      await Promise.resolve();
    });
    act(() =>
      result.current.update((current) => ({
        ...current,
        beats: current.beats.map((b) =>
          b.id === "hook" ? { ...b, spoken: "The latest opening line" } : b,
        ),
      })),
    );
    await act(async () => {
      manual = result.current.saveVersion("Ready to shoot");
      await Promise.resolve();
    });
    expect(scriptApi.save).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish({ version: 2, changed: true, updatedAt: new Date() });
      await first;
      expect(await manual).toBe(true);
    });
    expect(scriptApi.save).toHaveBeenLastCalledWith(
      "short",
      expect.objectContaining({
        baseVersion: 2,
        manual: true,
        label: "Ready to shoot",
        content: expect.objectContaining({
          meta: expect.objectContaining({
            caption: "Keep this caption",
            music: "Soft percussion",
          }),
          beats: expect.arrayContaining([
            expect.objectContaining({
              id: "hook",
              spoken: "The latest opening line",
            }),
          ]),
        }),
      }),
      undefined,
    );
    expect(result.current.status).toBe("saved");
  });
  it("does not lock a script when its working draft cannot be saved", async () => {
    vi.useFakeTimers();
    vi.mocked(scriptApi.save).mockRejectedValueOnce(
      new ApiError("Offline", 0, "network"),
    );
    const lock = vi.spyOn(scriptApi, "setLocked");
    const { result } = renderHook(() => useScriptDocument(options));
    act(() => result.current.setTitle("A draft still in progress"));
    await act(async () => {
      expect(await result.current.toggleLock()).toBe(false);
    });
    expect(lock).not.toHaveBeenCalled();
    expect(result.current.locked).toBe(false);
    expect(result.current.title).toBe("A draft still in progress");
  });
  it("keeps every field and stable source ID when scenes are duplicated and reordered", () => {
    const copy = duplicateScene(doc.beats, "body")!;
    expect(copy.id).not.toBe("body");
    expect(copy.beats[2]).toEqual({ ...doc.beats[1], id: copy.id });
    const moved = reorderScene(copy.beats, copy.id, "hook");
    expect(moved.map((b) => b.id)).toEqual([copy.id, "hook", "body", "cta"]);
    expect(doc.beats.map((b) => b.id)).toEqual(["hook", "body", "cta"]);
    const validated = validateShortForm({ ...doc, beats: moved });
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      expect(validated.doc.meta).toEqual(doc.meta);
      expect(validated.doc.beats[0].notes).toBe("Product facing camera");
    }
    expect(reorderScene(doc.beats, "missing", "hook")).toBe(doc.beats);
  });
  it("refuses a platform copy after a failed save and retains the copy dialog for retry", async () => {
    const duplicate = vi.spyOn(scriptApi, "duplicate");
    render(
      <PlatformCopyDialog
        current={doc.meta}
        title="One small change"
        scriptId="short"
        beforeCopy={async () => false}
        onClose={vi.fn()}
        onCopied={vi.fn()}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Make the copy" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Save the working draft before copying",
    );
    expect(duplicate).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Name of the copy")).toHaveValue(
      "One small change · Instagram Reels",
    );
  });
});
