import { useThrottledCallback } from "@mantine/hooks";
import { useCallback, useRef } from "react";
import { VListHandle } from "virtua";

import { findEndIndex, findStartIndex } from "#/helpers/virtua";

export function useRangeChange(
  virtuaHandleRef: React.RefObject<VListHandle | null>,
  onRangeChange: (startIndex: number, endIndex: number) => void,
) {
  const startIndexRef = useRef(-1);
  const endIndexRef = useRef(-1);
  const generationRef = useRef(0);

  const throttled = useThrottledCallback(function onScroll(generation: number) {
    // Drop trailing callbacks queued before a feed refresh/reset
    if (generation !== generationRef.current) return;

    const virtuaHandle = virtuaHandleRef.current;

    // Ignore scroll callbacks while the view is hidden (display: none -> viewportSize 0)
    if (!virtuaHandle || virtuaHandle.viewportSize <= 0) return;

    const startIndex = findStartIndex(virtuaHandle);
    const endIndex = findEndIndex(virtuaHandle);

    if (
      startIndex !== startIndexRef.current ||
      endIndex !== endIndexRef.current
    ) {
      onRangeChange(startIndex, endIndex);
    }
    startIndexRef.current = startIndex;
    endIndexRef.current = endIndex;
  }, 200);

  const onScroll = useCallback(() => {
    throttled(generationRef.current);
  }, [throttled]);

  const reset = useCallback(() => {
    generationRef.current += 1;
    startIndexRef.current = -1;
    endIndexRef.current = -1;
  }, []);

  return [onScroll, reset] as const;
}

/**
 * Computes the `[from, to)` slice of `filteredItems` that just scrolled past
 * the top of the viewport, clamping for optional headers so negative indices
 * never wrap around `Array.prototype.slice`.
 */
export function getScrolledPastRange(
  prevStart: number,
  nextStart: number,
  startOffset: number,
): [from: number, to: number] | undefined {
  if (nextStart <= startOffset || nextStart <= prevStart) return undefined;

  const from = Math.max(0, prevStart - startOffset);
  const to = nextStart - startOffset;
  return to > from ? [from, to] : undefined;
}
