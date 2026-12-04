import { App } from "@capacitor/app";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getPlatform } from "#/helpers/device";

import useSystemDarkMode from "./useSystemDarkMode";

vi.mock("@capacitor/app", () => ({
  App: {
    addListener: vi.fn(),
  },
}));

vi.mock("#/helpers/device", () => ({
  getPlatform: vi.fn(() => "web"),
}));

describe("useSystemDarkMode", () => {
  let matches = false;
  let changeListeners: Array<() => void> = [];

  beforeEach(() => {
    vi.clearAllMocks();
    matches = false;
    changeListeners = [];
    vi.mocked(getPlatform).mockReturnValue("web");

    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn(() => ({
        get matches() {
          return matches;
        },
        addEventListener: (_: string, cb: () => void) => {
          changeListeners.push(cb);
        },
        removeEventListener: (_: string, cb: () => void) => {
          changeListeners = changeListeners.filter((l) => l !== cb);
        },
      })),
    });
  });

  it("updates on MediaQueryList change events", () => {
    const { result } = renderHook(() => useSystemDarkMode());
    expect(result.current).toBe(false);

    act(() => {
      matches = true;
      changeListeners.forEach((cb) => cb());
    });

    expect(result.current).toBe(true);
  });

  it("re-syncs on visibilitychange when returning to visible without a media change event", () => {
    const { result } = renderHook(() => useSystemDarkMode());
    expect(result.current).toBe(false);

    act(() => {
      matches = true;
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: "visible",
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(result.current).toBe(true);
  });

  it("re-syncs on Capacitor appStateChange active event and cleans up listener", async () => {
    let appStateCallback: ((state: { isActive: boolean }) => void) | undefined;
    const remove = vi.fn().mockResolvedValue(undefined);
    vi.mocked(getPlatform).mockReturnValue("capacitor");
    vi.mocked(App.addListener).mockImplementation(((
      _event: string,
      cb: (state: { isActive: boolean }) => void,
    ) => {
      appStateCallback = cb;
      return Promise.resolve({ remove });
    }) as unknown as typeof App.addListener);

    const { result, unmount } = renderHook(() => useSystemDarkMode());
    await Promise.resolve();
    expect(result.current).toBe(false);

    act(() => {
      matches = true;
      appStateCallback?.({ isActive: true });
    });

    expect(result.current).toBe(true);

    unmount();
    expect(remove).toHaveBeenCalledOnce();
  });
});
