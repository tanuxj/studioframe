// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useCharacterNotebook } from "@/modules/scripts/screenplay/ui/use-character-notebook";
const response = (data: unknown, status = 200) =>
  ({
    ok: status < 400,
    status,
    json: async () => (status < 400 ? { data } : { error: { message: data } }),
  }) as Response;
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe("private character notebook autosave", () => {
  it("keeps edits to multiple characters and advances versions for edits made during a save", async () => {
    let finish: (value: Response) => void = () => {};
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(response({}))
      .mockImplementationOnce(
        () =>
          new Promise<Response>((r) => {
            finish = r;
          }),
      )
      .mockResolvedValueOnce(response({ version: 1 }))
      .mockResolvedValueOnce(response({ version: 2 }));
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useCharacterNotebook("script"));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      result.current.update("mara", "writing", "First thought");
      result.current.update("eli", "ideas", "Another thought");
    });
    let saving: Promise<void>;
    await act(async () => {
      saving = result.current.flush();
      await Promise.resolve();
    });
    act(() => result.current.update("mara", "writing", "The thought develops"));
    await act(async () => {
      finish(response({ version: 1 }));
      await saving;
    });
    expect(result.current.entries.mara.notes.writing).toBe(
      "The thought develops",
    );
    await act(async () => {
      await result.current.flush();
    });
    const writes = fetcher.mock.calls
      .filter((call: unknown[]) => !!call[1])
      .map((call: unknown[]) =>
        JSON.parse((call[1] as RequestInit).body as string),
      );
    expect(writes).toEqual([
      {
        characterId: "mara",
        baseVersion: 0,
        notes: { writing: "First thought" },
      },
      {
        characterId: "eli",
        baseVersion: 0,
        notes: { ideas: "Another thought" },
      },
      {
        characterId: "mara",
        baseVersion: 1,
        notes: { writing: "The thought develops" },
      },
    ]);
    expect(result.current.status).toBe("saved");
  });
  it("retains failed notes for retry and never overwrites a conflict automatically", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(response({}))
      .mockRejectedValueOnce(Error("Offline"))
      .mockResolvedValueOnce(response("Changed in another tab", 409));
    vi.stubGlobal("fetch", fetcher);
    const { result } = renderHook(() => useCharacterNotebook("script"));
    await act(async () => {
      await Promise.resolve();
    });
    act(() => result.current.update("mara", "research", "My source notes"));
    await act(async () => {
      await result.current.flush();
    });
    expect(result.current.status).toBe("error");
    expect(result.current.entries.mara.notes.research).toBe("My source notes");
    await act(async () => {
      await result.current.flush();
    });
    expect(result.current.error).toBe("Changed in another tab");
    await act(async () => {
      vi.advanceTimersByTime(15000);
      await result.current.flush();
    });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(result.current.entries.mara.notes.research).toBe("My source notes");
  });
});
