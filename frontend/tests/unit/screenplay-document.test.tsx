// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useScreenplay } from "@/modules/scripts/screenplay/ui/use-screenplay";
import {
  ApiError,
  scriptApi,
} from "@/modules/scripts/screenplay/ui/script-api";
import type { ScreenplayDoc } from "@/modules/scripts/screenplay/model";

const initialDoc: ScreenplayDoc = {
  titlePage: {},
  blocks: [{ id: "scene", type: "scene_heading", text: "INT. CAFE - DAY" }],
};
const initial = {
  title: "The quiet between",
  version: 1,
  locked: false,
  doc: initialDoc,
};
const saved = (version: number) => ({
  version,
  changed: true,
  updatedAt: new Date(),
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(scriptApi, "save").mockResolvedValue(saved(2));
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("connected screenplay document controller", () => {
  it("autosaves outline, profiles and draft settings with the screenplay instead of dropping metadata", async () => {
    const { result } = renderHook(() => useScreenplay("script", initial));
    const doc: ScreenplayDoc = {
      ...initialDoc,
      settings: {
        paperSize: "a4",
        draft: { status: "revision", label: "Second pass", color: "blue" },
      },
      workspace: {
        scenes: { scene: { notes: "Not in the export", actId: "act" } },
        characters: { MARA: { motivation: "To stay" } },
        acts: [{ id: "act", title: "Setup", sequences: [] }],
      },
    };
    act(() => result.current.commit(doc));
    await act(async () => {
      vi.advanceTimersByTime(1100);
      await Promise.resolve();
    });
    expect(scriptApi.save).toHaveBeenCalledWith(
      "script",
      expect.objectContaining({ baseVersion: 1, content: doc }),
      undefined,
    );
    expect(result.current.status).toBe("saved");
    expect(result.current.revision).toBe(2);
  });
  it("undoes and redoes outline assignments and screenplay order together", () => {
    const { result } = renderHook(() => useScreenplay("script", initial));
    const doc: ScreenplayDoc = {
      ...initialDoc,
      blocks: [
        ...initialDoc.blocks,
        { id: "next", type: "scene_heading", text: "EXT. HARBOR - NIGHT" },
      ],
      workspace: {
        scenes: { next: { actId: "final" } },
        acts: [{ id: "final", title: "Resolution", sequences: [] }],
      },
    };
    act(() => result.current.commit(doc));
    act(() => result.current.undo());
    expect(result.current.doc).toEqual(initialDoc);
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.redo());
    expect(result.current.doc).toEqual(doc);
    expect(result.current.canUndo).toBe(true);
  });
  it("queues a manual checkpoint after an in-flight save using the new server version", async () => {
    let finish!: (value: ReturnType<typeof saved>) => void;
    vi.mocked(scriptApi.save)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      )
      .mockResolvedValueOnce(saved(3));
    const { result } = renderHook(() => useScreenplay("script", initial));
    act(() =>
      result.current.commit({
        ...initialDoc,
        workspace: { characters: { MARA: { arc: "Learns to stay" } } },
      }),
    );
    let auto!: Promise<boolean>, checkpoint!: Promise<boolean>;
    act(() => {
      auto = result.current.save();
      checkpoint = result.current.save({ manual: true, label: "Table read" });
    });
    await act(async () => {
      finish(saved(2));
      await auto;
      await checkpoint;
    });
    expect(scriptApi.save).toHaveBeenNthCalledWith(
      2,
      "script",
      expect.objectContaining({
        baseVersion: 2,
        manual: true,
        label: "Table read",
        content: expect.objectContaining({
          workspace: { characters: { MARA: { arc: "Learns to stay" } } },
        }),
      }),
      undefined,
    );
    expect(result.current.revision).toBe(3);
  });
  it("keeps the working document editable after a network failure and preserves it on retry", async () => {
    vi.mocked(scriptApi.save)
      .mockRejectedValueOnce(new ApiError("Network error", 0, "network"))
      .mockResolvedValueOnce(saved(2));
    const { result } = renderHook(() => useScreenplay("script", initial));
    const doc: ScreenplayDoc = {
      ...initialDoc,
      workspace: { scenes: { scene: { notes: "Keep this thought." } } },
    };
    act(() => result.current.commit(doc));
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.status).toBe("offline");
    expect(result.current.doc).toEqual(doc);
    await act(async () => {
      vi.advanceTimersByTime(5000);
      await Promise.resolve();
    });
    expect(result.current.status).toBe("saved");
    expect(vi.mocked(scriptApi.save).mock.calls.at(-1)?.[1].content).toEqual(
      doc,
    );
  });
});
