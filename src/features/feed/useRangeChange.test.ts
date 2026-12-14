import { act, renderHook } from "@testing-library/react";
import { VListHandle } from "virtua";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getScrolledPastRange, useRangeChange } from "./useRangeChange";

function createHandle(
  scrollOffset: number,
  viewportSize: number,
  itemHeight = 100,
): VListHandle {
  return {
    scrollOffset,
    viewportSize,
    findItemIndex: (offset: number) => Math.floor(offset / itemHeight),
  } as VListHandle;
}

describe("getScrolledPastRange", () => {
  it("clamps negative start offsets when a header is present", () => {
    expect(getScrolledPastRange(0, 2, 1)).toEqual([0, 1]);
    expect(getScrolledPastRange(1, 4, 1)).toEqual([0, 3]);
    expect(getScrolledPastRange(3, 5, 1)).toEqual([2, 4]);
  });

  it("returns undefined when scrolling up or staying on the header", () => {
    expect(getScrolledPastRange(0, 1, 1)).toBeUndefined();
    expect(getScrolledPastRange(5, 3, 0)).toBeUndefined();
    expect(getScrolledPastRange(2, 2, 0)).toBeUndefined();
  });
});

describe("useRangeChange", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("ignores scroll callbacks while the viewport is hidden (viewportSize <= 0)", () => {
    const onRangeChange = vi.fn();
    const ref = { current: createHandle(1500, 0) };

    const { result } = renderHook(() => useRangeChange(ref, onRangeChange));
    act(() => {
      result.current[0]();
    });

    expect(onRangeChange).not.toHaveBeenCalled();
  });

  it("cancels pending trailing callbacks and resets range on reset()", () => {
    const onRangeChange = vi.fn();
    const ref = { current: createHandle(0, 500) };

    const { result } = renderHook(() => useRangeChange(ref, onRangeChange));

    act(() => {
      result.current[0]();
    });
    expect(onRangeChange).toHaveBeenCalledWith(0, 5);

    // Queue a trailing scroll event, then reset (e.g. pull-to-refresh)
    ref.current = createHandle(1500, 500);
    act(() => {
      result.current[0]();
      result.current[1]();
      vi.advanceTimersByTime(500);
    });

    expect(onRangeChange).toHaveBeenCalledTimes(1);

    // After reset, returning to (0, 5) emits again cleanly
    ref.current = createHandle(0, 500);
    act(() => {
      result.current[0]();
    });
    expect(onRangeChange).toHaveBeenCalledTimes(2);
    expect(onRangeChange).toHaveBeenLastCalledWith(0, 5);
  });
});
