// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook } from "@testing-library/react";
import { useTypewriterSound } from "@/modules/scripts/screenplay/ui/use-typewriter-sound";
const audio = vi.hoisted(() => ({
  created: vi.fn(),
  unlock: vi.fn(),
  play: vi.fn(),
  mute: vi.fn(),
  dispose: vi.fn(),
}));
vi.mock("@/modules/scripts/screenplay/ui/typewriter-audio", () => ({
  TypewriterAudio: class {
    constructor() {
      audio.created();
    }
    unlock = audio.unlock;
    play = audio.play;
    mute = audio.mute;
    dispose = audio.dispose;
  },
}));
const preference = "studioframe:typewriter-sound";
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  audio.unlock.mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("optional typewriter sound", () => {
  it("starts silent and never creates audio until the user enables it", () => {
    const { result } = renderHook(() => useTypewriterSound());
    act(() => {
      result.current.keyDown(new KeyboardEvent("keydown", { key: "a" }));
      result.current.input(
        new InputEvent("input", { inputType: "insertText", data: "a" }),
      );
    });
    expect(result.current.enabled).toBe(false);
    expect(audio.created).not.toHaveBeenCalled();
    act(() => {
      expect(result.current.toggle()).toBe(true);
    });
    expect(result.current.enabled).toBe(true);
    expect(localStorage.getItem(preference)).toBe("on");
    expect(audio.unlock).toHaveBeenCalledOnce();
  });
  it("plays one sound per edit, differentiates writing keys, and ignores navigation, shortcuts and paste", () => {
    const { result } = renderHook(() => useTypewriterSound());
    act(() => {
      result.current.toggle();
    });
    act(() => {
      result.current.keyDown(new KeyboardEvent("keydown", { key: "a" }));
      result.current.input(
        new InputEvent("input", { inputType: "insertText", data: "a" }),
      );
      result.current.keyDown(new KeyboardEvent("keydown", { key: " " }));
      result.current.input(
        new InputEvent("input", { inputType: "insertText", data: " " }),
      );
      result.current.keyDown(
        new KeyboardEvent("keydown", { key: "Backspace" }),
      );
      result.current.input(
        new InputEvent("input", { inputType: "deleteContentBackward" }),
      );
      result.current.keyDown(new KeyboardEvent("keydown", { key: "Enter" }));
      for (const key of ["ArrowDown", "Shift", "Tab", "Escape"])
        result.current.keyDown(new KeyboardEvent("keydown", { key }));
      result.current.keyDown(
        new KeyboardEvent("keydown", { key: "s", ctrlKey: true }),
      );
      result.current.keyDown(
        new KeyboardEvent("keydown", { key: "v", metaKey: true }),
      );
      result.current.keyDown(
        new KeyboardEvent("keydown", { key: "1", altKey: true }),
      );
      result.current.input(
        new InputEvent("input", {
          inputType: "insertFromPaste",
          data: "A whole paragraph",
        }),
      );
    });
    expect(audio.play.mock.calls.map((call) => call[0])).toEqual([
      "letter",
      "space",
      "erase",
      "return",
    ]);
  });
  it("handles mobile input and composed text without a burst or duplicate commit sounds", () => {
    const { result } = renderHook(() => useTypewriterSound());
    act(() => {
      result.current.toggle();
    });
    act(() => {
      result.current.input(
        new InputEvent("input", { inputType: "insertText", data: "Hello" }),
      );
      result.current.keyDown(
        new KeyboardEvent("keydown", { key: "Process", isComposing: true }),
      );
      result.current.input(
        new InputEvent("input", {
          inputType: "insertCompositionText",
          data: "日本",
          isComposing: true,
        }),
      );
      result.current.input(
        new CompositionEvent("compositionend", { data: "日本" }),
      );
      result.current.input(
        new InputEvent("input", { inputType: "insertText", data: "日本" }),
      );
    });
    expect(audio.play.mock.calls.map((call) => call[0])).toEqual([
      "letter",
      "letter",
    ]);
  });
  it("remembers the setting, mutes immediately, syncs another tab, and releases audio on unmount", () => {
    localStorage.setItem(preference, "on");
    const { result, unmount } = renderHook(() => useTypewriterSound());
    expect(result.current.enabled).toBe(true);
    expect(audio.created).not.toHaveBeenCalled();
    act(() =>
      result.current.keyDown(new KeyboardEvent("keydown", { key: "a" })),
    );
    act(() => {
      result.current.toggle();
    });
    expect(result.current.enabled).toBe(false);
    expect(audio.mute).toHaveBeenCalled();
    act(() =>
      result.current.keyDown(new KeyboardEvent("keydown", { key: "b" })),
    );
    expect(audio.play).toHaveBeenCalledOnce();
    act(() => {
      localStorage.setItem(preference, "on");
      window.dispatchEvent(new StorageEvent("storage", { key: preference }));
    });
    expect(result.current.enabled).toBe(true);
    unmount();
    expect(audio.dispose).toHaveBeenCalledOnce();
  });
  it("leaves sound off if the browser cannot initialize audio", () => {
    audio.unlock.mockReturnValue(false);
    const { result } = renderHook(() => useTypewriterSound());
    act(() => {
      expect(result.current.toggle()).toBe(false);
    });
    expect(result.current.enabled).toBe(false);
    expect(localStorage.getItem(preference)).toBeNull();
  });
});
