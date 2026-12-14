import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import Collapsible from "./Collapsible";

interface MockAnimation {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  onfinish: (() => void) | null;
  cancel: ReturnType<typeof vi.fn>;
  finish: () => void;
}

function mockElementAnimate(el: HTMLElement) {
  const animations: MockAnimation[] = [];
  el.animate = vi.fn(
    (keyframes: Keyframe[] | PropertyIndexedKeyframes | null, options) => {
      const anim: MockAnimation = {
        keyframes: Array.isArray(keyframes) ? keyframes : [],
        options: (options ?? {}) as KeyframeAnimationOptions,
        onfinish: null,
        cancel: vi.fn(),
        finish() {
          this.onfinish?.();
        },
      };
      animations.push(anim);
      return anim as unknown as Animation;
    },
  );
  return animations;
}

function mockHeights(
  outer: HTMLElement,
  inner: HTMLElement,
  heights: { outerHeight: number; innerHeight: number; outerTop?: number },
) {
  vi.spyOn(outer, "getBoundingClientRect").mockImplementation(
    () =>
      ({
        top: heights.outerTop ?? 100,
        bottom: (heights.outerTop ?? 100) + heights.outerHeight,
        left: 0,
        right: 300,
        width: 300,
        height: heights.outerHeight,
        x: 0,
        y: heights.outerTop ?? 100,
        toJSON: () => ({}),
      }) as DOMRect,
  );
  Object.defineProperty(inner, "offsetHeight", {
    configurable: true,
    get: () => heights.innerHeight,
  });
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("Collapsible", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defers mounting children when initially collapsed and mounts on first expand", async () => {
    const childRender = vi.fn();
    function Child() {
      childRender();
      return <div>Subtree</div>;
    }

    const { container, rerender } = render(
      <Collapsible collapsed={true}>
        <Child />
      </Collapsible>,
    );

    const outer = container.firstElementChild as HTMLDivElement;
    const inner = outer.firstElementChild as HTMLDivElement;

    expect(childRender).not.toHaveBeenCalled();
    expect(outer.getAttribute("aria-hidden")).toBe("true");
    expect(outer.style.height).toBe("0px");
    expect(inner.style.display).toBe("none");

    const anims = mockElementAnimate(outer);
    mockHeights(outer, inner, { outerHeight: 0, innerHeight: 240 });

    rerender(
      <Collapsible collapsed={false}>
        <Child />
      </Collapsible>,
    );
    await flushMicrotasks();

    expect(childRender).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Subtree")).toBeTruthy();
    expect(anims).toHaveLength(1);
    expect(anims[0]!.keyframes).toEqual([
      { height: "0px" },
      { height: "240px" },
    ]);
    expect(anims[0]!.options).toEqual({ duration: 200, easing: "ease" });
    expect(outer.style.contain).toBe("strict");

    anims[0]!.finish();
    expect(outer.style.height).toBe("");
    expect(outer.style.overflow).toBe("");
    expect(outer.style.contain).toBe("");
  });

  it("animates collapse immediately with zero delay and hides content on finish", async () => {
    const { container, rerender } = render(
      <Collapsible collapsed={false}>
        <div>Content</div>
      </Collapsible>,
    );

    const outer = container.firstElementChild as HTMLDivElement;
    const inner = outer.firstElementChild as HTMLDivElement;
    const anims = mockElementAnimate(outer);
    mockHeights(outer, inner, { outerHeight: 320, innerHeight: 320 });

    rerender(
      <Collapsible collapsed={true}>
        <div>Content</div>
      </Collapsible>,
    );
    await flushMicrotasks();

    expect(anims).toHaveLength(1);
    expect(anims[0]!.keyframes).toEqual([
      { height: "320px" },
      { height: "0px" },
    ]);
    expect(outer.style.height).toBe("0px");
    expect(outer.style.overflow).toBe("hidden");
    expect(inner.style.display).toBe("");

    anims[0]!.finish();
    expect(inner.style.display).toBe("none");
    expect(outer.style.contain).toBe("");
  });

  it("reverses smoothly from live height when interrupted mid-animation", async () => {
    const { container, rerender } = render(
      <Collapsible collapsed={false}>
        <div>Content</div>
      </Collapsible>,
    );

    const outer = container.firstElementChild as HTMLDivElement;
    const inner = outer.firstElementChild as HTMLDivElement;
    const anims = mockElementAnimate(outer);
    const heights = { outerHeight: 400, innerHeight: 400 };
    mockHeights(outer, inner, heights);

    rerender(
      <Collapsible collapsed={true}>
        <div>Content</div>
      </Collapsible>,
    );
    await flushMicrotasks();

    expect(anims).toHaveLength(1);
    // Simulate being halfway through collapse when user taps again
    heights.outerHeight = 200;

    rerender(
      <Collapsible collapsed={false}>
        <div>Content</div>
      </Collapsible>,
    );
    await flushMicrotasks();

    expect(anims[0]!.cancel).toHaveBeenCalledTimes(1);
    expect(anims).toHaveLength(2);
    expect(anims[1]!.keyframes).toEqual([
      { height: "200px" },
      { height: "400px" },
    ]);
    expect(anims[1]!.options.duration).toBe(100);
  });

  it("clamps very tall subtrees to visible viewport plus buffer and waits one paint for virtua pre-mount", async () => {
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });

    const { container, rerender } = render(
      <div className="virtual-scroller">
        <Collapsible collapsed={false} clampToViewport>
          <div>Huge thread</div>
        </Collapsible>
      </div>,
    );

    const scroller = container.firstElementChild as HTMLDivElement;
    const outer = scroller.firstElementChild as HTMLDivElement;
    const inner = outer.firstElementChild as HTMLDivElement;
    const anims = mockElementAnimate(outer);

    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 800,
      left: 0,
      right: 400,
      width: 400,
      height: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(scroller, "scrollHeight", {
      configurable: true,
      value: 10_000,
    });
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      value: 1_000,
    });
    Object.defineProperty(scroller, "clientHeight", {
      configurable: true,
      value: 800,
    });

    // Outer starts at y=100, so visible below is 700 + 180px buffer = 880px
    mockHeights(outer, inner, {
      outerHeight: 5_000,
      innerHeight: 5_000,
      outerTop: 100,
    });

    rerender(
      <div className="virtual-scroller">
        <Collapsible collapsed={true} clampToViewport>
          <div>Huge thread</div>
        </Collapsible>
      </div>,
    );
    await flushMicrotasks();

    // Frame 0: clamped off-screen so virtua mounts incoming items before sliding
    expect(outer.style.height).toBe("880px");
    expect(anims).toHaveLength(0);
    expect(rafQueue).toHaveLength(1);

    // First rAF schedules second rAF (after layout + ResizeObserver + paint)
    rafQueue.shift()!(16);
    expect(anims).toHaveLength(0);
    expect(rafQueue).toHaveLength(1);

    // Second rAF starts the WAAPI slide from the clamped height
    rafQueue.shift()!(32);
    expect(anims).toHaveLength(1);
    expect(anims[0]!.keyframes).toEqual([
      { height: "880px" },
      { height: "0px" },
    ]);
  });

  it("cancels pending pre-mount rAF cleanly if re-expanded before the slide starts", async () => {
    const rafQueue: FrameRequestCallback[] = [];
    const cancelSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => undefined);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });

    const { container, rerender } = render(
      <div className="virtual-scroller">
        <Collapsible collapsed={false} clampToViewport>
          <div>Huge thread</div>
        </Collapsible>
      </div>,
    );

    const scroller = container.firstElementChild as HTMLDivElement;
    const outer = scroller.firstElementChild as HTMLDivElement;
    const inner = outer.firstElementChild as HTMLDivElement;
    const anims = mockElementAnimate(outer);

    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue({
      top: 0,
      bottom: 800,
      left: 0,
      right: 400,
      width: 400,
      height: 800,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    Object.defineProperty(scroller, "scrollHeight", {
      configurable: true,
      value: 10_000,
    });
    Object.defineProperty(scroller, "scrollTop", {
      configurable: true,
      value: 1_000,
    });
    Object.defineProperty(scroller, "clientHeight", {
      configurable: true,
      value: 800,
    });

    const heights = { outerHeight: 5_000, innerHeight: 5_000, outerTop: 100 };
    mockHeights(outer, inner, heights);

    rerender(
      <div className="virtual-scroller">
        <Collapsible collapsed={true} clampToViewport>
          <div>Huge thread</div>
        </Collapsible>
      </div>,
    );
    await flushMicrotasks();

    expect(outer.style.height).toBe("880px");
    heights.outerHeight = 880;

    // Immediately re-expand before the pre-mount rAF fires
    rerender(
      <div className="virtual-scroller">
        <Collapsible collapsed={false} clampToViewport>
          <div>Huge thread</div>
        </Collapsible>
      </div>,
    );
    await flushMicrotasks();

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(anims).toHaveLength(0);
    expect(outer.style.height).toBe("");
    expect(outer.style.overflow).toBe("");
    expect(outer.style.contain).toBe("");
  });

  it("batches multiple simultaneous collapsibles into one read phase before any write phase", async () => {
    const events: string[] = [];

    const { container, rerender } = render(
      <div>
        <Collapsible collapsed={false}>
          <div>Body</div>
        </Collapsible>
        <Collapsible collapsed={false}>
          <div>Children</div>
        </Collapsible>
      </div>,
    );

    const [outerA, outerB] = [
      container.firstElementChild!.children[0] as HTMLDivElement,
      container.firstElementChild!.children[1] as HTMLDivElement,
    ];
    const innerA = outerA.firstElementChild as HTMLDivElement;
    const innerB = outerB.firstElementChild as HTMLDivElement;

    for (const [label, outer, inner] of [
      ["A", outerA, innerA],
      ["B", outerB, innerB],
    ] as const) {
      Object.defineProperty(inner, "offsetHeight", {
        configurable: true,
        get: () => 150,
      });
      vi.spyOn(outer, "getBoundingClientRect").mockImplementation(() => {
        events.push(`read:${label}`);
        return {
          top: 100,
          bottom: 250,
          left: 0,
          right: 300,
          width: 300,
          height: 150,
          x: 0,
          y: 100,
          toJSON: () => ({}),
        } as DOMRect;
      });
      outer.animate = vi.fn(() => {
        events.push(`write:${label}`);
        return { onfinish: null, cancel: vi.fn() } as unknown as Animation;
      });
    }

    rerender(
      <div>
        <Collapsible collapsed={true}>
          <div>Body</div>
        </Collapsible>
        <Collapsible collapsed={true}>
          <div>Children</div>
        </Collapsible>
      </div>,
    );
    await flushMicrotasks();

    expect(events).toEqual(["read:A", "read:B", "write:A", "write:B"]);
  });
});
