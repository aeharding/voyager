import React, { useLayoutEffect, useRef, useState } from "react";

import { cx } from "#/helpers/css";
import { getScrollParent } from "#/helpers/dom";

import styles from "./Collapsible.module.css";

const DEFAULT_DURATION_MS = 200;
const DEFAULT_EASING = "ease";
// Just inside virtua's default 200px bufferSize so trimmed mega-threads land
// incoming root comments inside the pre-mount buffer with ~3-4 frames of
// off-screen runway before entering the viewport.
const VIEWPORT_CLAMP_BUFFER_PX = 180;
const MIN_REVERSAL_DURATION_MS = 60;

interface CollapsibleProps {
  collapsed: boolean;
  duration?: number;
  easing?: string;
  /**
   * Clamps collapse/expand travel to the visible portion of the enclosing
   * scroll container (plus an off-screen buffer) when the top edge is in view
   * and scroll runway allows, preventing off-screen animation stalls on very
   * tall subtrees without shifting scrollTop.
   */
  clampToViewport?: boolean;
  className?: string;
  children: React.ReactNode;
}

interface PendingTransition {
  outer: HTMLDivElement;
  inner: HTMLDivElement;
  collapsed: boolean;
  duration: number;
  easing: string;
  clampToViewport: boolean;
  animRef: React.RefObject<Animation | null>;
  rafRef: React.RefObject<number | null>;
}

interface ScrollerMetrics {
  top: number;
  bottom: number;
  remainingSafeTrim: number;
}

type TransitionPlan =
  | { kind: "static" }
  | {
      kind: "animate";
      from: number;
      to: number;
      duration: number;
      trimmed: boolean;
    };

interface PreparedAnimation {
  entry: PendingTransition;
  from: number;
  to: number;
  duration: number;
}

const pendingTransitions = new Map<HTMLDivElement, PendingTransition>();
let flushScheduled = false;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function cancelActive(
  animRef: React.RefObject<Animation | null>,
  rafRef: React.RefObject<number | null>,
) {
  if (rafRef.current !== null) {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }
  animRef.current?.cancel();
  animRef.current = null;
}

function applyStaticState(
  outer: HTMLDivElement,
  inner: HTMLDivElement,
  collapsed: boolean,
) {
  outer.style.height = collapsed ? "0px" : "";
  outer.style.overflow = collapsed ? "hidden" : "";
  outer.style.contain = "";
  inner.style.display = collapsed ? "none" : "";
}

function computeReversalDuration(
  baseDuration: number,
  travel: number,
  fullSpan: number,
): number {
  if (fullSpan <= 0) return baseDuration;
  return Math.max(
    MIN_REVERSAL_DURATION_MS,
    Math.round(baseDuration * Math.min(1, travel / fullSpan)),
  );
}

function computeTransitionPlan({
  collapsed,
  wasAnimating,
  currentHeight,
  contentHeight,
  duration,
  outerTop,
  metrics,
}: {
  collapsed: boolean;
  wasAnimating: boolean;
  currentHeight: number;
  contentHeight: number;
  duration: number;
  outerTop: number;
  metrics: ScrollerMetrics | undefined;
}): TransitionPlan {
  const topInView = metrics != null && outerTop >= metrics.top - 1;
  const visibleLimit =
    metrics != null
      ? Math.max(0, metrics.bottom - outerTop) + VIEWPORT_CLAMP_BUFFER_PX
      : Infinity;

  if (collapsed) {
    let from = currentHeight;
    let trimmed = false;

    if (
      !wasAnimating &&
      topInView &&
      metrics &&
      from > visibleLimit &&
      metrics.remainingSafeTrim > 0
    ) {
      const trim = Math.min(from - visibleLimit, metrics.remainingSafeTrim);
      if (trim > 0) {
        from -= trim;
        metrics.remainingSafeTrim -= trim;
        trimmed = true;
      }
    }

    if (from <= 0.5) return { kind: "static" };

    const span = Math.min(contentHeight, visibleLimit);
    return {
      kind: "animate",
      from,
      to: 0,
      duration: wasAnimating
        ? computeReversalDuration(duration, from, span)
        : duration,
      trimmed,
    };
  }

  const from = currentHeight;
  const to =
    topInView && contentHeight > visibleLimit && from <= visibleLimit
      ? visibleLimit
      : contentHeight;

  if (to - from <= 0.5) return { kind: "static" };

  return {
    kind: "animate",
    from,
    to,
    duration: wasAnimating
      ? computeReversalDuration(duration, to - from, to)
      : duration,
    trimmed: false,
  };
}

function scheduleAfterPaint(
  rafRef: React.RefObject<number | null>,
  callback: () => void,
) {
  // Double rAF guarantees one full layout + ResizeObserver + paint cycle
  // completes before the callback fires.
  const firstRaf = requestAnimationFrame(() => {
    if (rafRef.current !== firstRaf) return;
    const secondRaf = requestAnimationFrame(() => {
      if (rafRef.current !== secondRaf) return;
      rafRef.current = null;
      callback();
    });
    rafRef.current = secondRaf;
  });
  rafRef.current = firstRaf;
}

function startHeightAnimation({
  entry,
  from,
  to,
  duration,
}: PreparedAnimation) {
  const { outer, inner, collapsed, easing, animRef } = entry;
  if (!outer.isConnected || !inner.isConnected) return;

  // Set resting target height underneath WAAPI so completion never flashes.
  outer.style.height = collapsed ? "0px" : "";
  outer.style.overflow = "hidden";
  outer.style.contain = "strict";

  const anim = outer.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration,
    easing,
  });
  animRef.current = anim;
  anim.onfinish = () => {
    if (animRef.current !== anim) return;
    animRef.current = null;
    applyStaticState(outer, inner, collapsed);
  };
}

function flushPendingTransitions() {
  flushScheduled = false;
  const entries = [...pendingTransitions.values()].filter(
    (entry) => entry.outer.isConnected && entry.inner.isConnected,
  );
  pendingTransitions.clear();
  if (entries.length === 0) return;

  const skipAnimation = prefersReducedMotion();

  // Phase 1 (prep writes): cancel pending pre-mount frames and unhide expanding
  // content so every measurement in Phase 2 shares a single browser reflow.
  for (const entry of entries) {
    if (entry.rafRef.current !== null) {
      cancelAnimationFrame(entry.rafRef.current);
      entry.rafRef.current = null;
    }
    if (!entry.collapsed && entry.inner.style.display === "none") {
      entry.inner.style.display = "";
    }
  }

  // Phase 2 (all layout reads): zero DOM writes inside this pass.
  const scrollerMetrics = new Map<HTMLElement, ScrollerMetrics>();
  const measurements = entries.map((entry) => {
    const wasAnimating = entry.animRef.current != null;
    const outerRect = entry.outer.getBoundingClientRect();
    const contentHeight = entry.inner.offsetHeight;

    let scroller: HTMLElement | null = null;
    if (entry.clampToViewport && contentHeight > 0) {
      const found = getScrollParent(entry.outer);
      if (found) {
        scroller = found;
        if (!scrollerMetrics.has(found)) {
          const rect = found.getBoundingClientRect();
          scrollerMetrics.set(found, {
            top: rect.top,
            bottom: rect.bottom,
            remainingSafeTrim: Math.max(
              0,
              found.scrollHeight - (found.scrollTop + found.clientHeight),
            ),
          });
        }
      }
    }

    return {
      entry,
      wasAnimating,
      outerTop: outerRect.top,
      currentHeight: outerRect.height,
      contentHeight,
      scroller,
    };
  });

  // Phase 3 (all DOM writes & WAAPI starts): zero layout reads inside this pass.
  const prepared: PreparedAnimation[] = [];
  let needsPreMountFrame = false;

  for (const m of measurements) {
    const { entry } = m;
    cancelActive(entry.animRef, entry.rafRef);

    const canAnimate =
      !skipAnimation &&
      entry.duration > 0 &&
      typeof entry.outer.animate === "function";

    if (!canAnimate) {
      applyStaticState(entry.outer, entry.inner, entry.collapsed);
      continue;
    }

    const plan = computeTransitionPlan({
      collapsed: entry.collapsed,
      wasAnimating: m.wasAnimating,
      currentHeight: m.currentHeight,
      contentHeight: m.contentHeight,
      duration: entry.duration,
      outerTop: m.outerTop,
      metrics: m.scroller ? scrollerMetrics.get(m.scroller) : undefined,
    });

    if (plan.kind === "static") {
      applyStaticState(entry.outer, entry.inner, entry.collapsed);
      continue;
    }

    if (plan.trimmed) needsPreMountFrame = true;
    prepared.push({
      entry,
      from: plan.from,
      to: plan.to,
      duration: plan.duration,
    });
  }

  if (prepared.length === 0) return;

  if (needsPreMountFrame && typeof requestAnimationFrame === "function") {
    // Hold the off-screen clamped height for one paint cycle so virtua mounts
    // incoming root comments off-screen before the batch starts sliding.
    for (const item of prepared) {
      const { outer, rafRef } = item.entry;
      outer.style.height = `${item.from}px`;
      outer.style.overflow = "hidden";
      outer.style.contain = "strict";
      scheduleAfterPaint(rafRef, () => startHeightAnimation(item));
    }
  } else {
    for (const item of prepared) {
      startHeightAnimation(item);
    }
  }
}

function scheduleTransition(entry: PendingTransition) {
  pendingTransitions.set(entry.outer, entry);
  if (!flushScheduled) {
    flushScheduled = true;
    queueMicrotask(flushPendingTransitions);
  }
}

export default function Collapsible({
  collapsed,
  duration = DEFAULT_DURATION_MS,
  easing = DEFAULT_EASING,
  clampToViewport = false,
  className,
  children,
}: CollapsibleProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const rafRef = useRef<number | null>(null);
  const prevCollapsedRef = useRef(collapsed);

  // Skip mounting descendants when mounting already collapsed (e.g. scrolling
  // past collapsed threads in virtua); keep mounted after first expand so
  // re-expanding has zero React mount cost.
  const [mounted, setMounted] = useState(!collapsed);
  if (!collapsed && !mounted) {
    setMounted(true);
  }

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    if (prevCollapsedRef.current) {
      applyStaticState(outer, inner, true);
    }

    return () => {
      pendingTransitions.delete(outer);
      cancelActive(animRef, rafRef);
    };
  }, []);

  useLayoutEffect(() => {
    if (prevCollapsedRef.current === collapsed) return;
    prevCollapsedRef.current = collapsed;

    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    scheduleTransition({
      outer,
      inner,
      collapsed,
      duration,
      easing,
      clampToViewport,
      animRef,
      rafRef,
    });
  }, [collapsed, duration, easing, clampToViewport]);

  return (
    <div
      ref={outerRef}
      aria-hidden={collapsed}
      className={cx(styles.collapsible, className)}
    >
      <div ref={innerRef}>{mounted ? children : null}</div>
    </div>
  );
}
