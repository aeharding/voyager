import { act, fireEvent, render } from "@testing-library/react";
import { Provider } from "react-redux";
import { describe, expect, it, vi } from "vitest";

import store from "#/store";

import SlidingItem, { ActionList } from "./SlidingItem";

vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonItemSliding: ({
    children,
    onIonDrag,
    ...rest
  }: React.HTMLAttributes<HTMLDivElement> & {
    onIonDrag?: (e: CustomEvent) => void;
  }) => (
    <div
      data-testid="sliding"
      ref={(el) => {
        if (!el) return;
        const target = el as HTMLDivElement & {
          closeOpened?: ReturnType<typeof vi.fn>;
          __onIonDrag?: (e: CustomEvent) => void;
        };
        target.closeOpened ??= vi.fn();
        target.__onIonDrag = onIonDrag;
      }}
      {...rest}
    >
      {children}
    </div>
  ),
  IonItemOptions: ({ children }: React.PropsWithChildren) => (
    <div>{children}</div>
  ),
  IonItemOption: ({ children }: React.PropsWithChildren) => (
    <div>{children}</div>
  ),
}));

vi.mock("./ActionContents", () => ({
  default: () => null,
}));

type MockSlidingEl = HTMLDivElement & {
  closeOpened: ReturnType<typeof vi.fn>;
  __onIonDrag: (e: CustomEvent) => void;
};

function emitDrag(el: MockSlidingEl, ratio: number) {
  const event = new CustomEvent("ionDrag", { detail: { ratio } });
  Object.defineProperty(event, "target", { value: el });
  act(() => {
    el.__onIonDrag(event);
  });
}

function mockRect(el: HTMLElement, top: number, height = 200) {
  vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
    top,
    bottom: top + height,
    height,
    left: 0,
    right: 400,
    width: 400,
    x: 0,
    y: top,
    toJSON: () => ({}),
  });
}

function renderSliding(onTrigger: () => void) {
  const endActions: ActionList = [
    { icon: "eye-off", trigger: onTrigger, bgColor: "danger" },
    undefined,
  ];
  const result = render(
    <Provider store={store}>
      <SlidingItem
        startActions={[undefined, undefined]}
        endActions={endActions}
      >
        <div>Post</div>
      </SlidingItem>
    </Provider>,
  );
  return {
    ...result,
    sliding: result.getByTestId("sliding") as MockSlidingEl,
  };
}

describe("SlidingItem", () => {
  it("triggers the action on a normal swipe", () => {
    const trigger = vi.fn();
    const { sliding } = renderSliding(trigger);
    mockRect(sliding, 300);

    fireEvent.touchStart(sliding, { touches: [{ clientY: 360 }] });
    emitDrag(sliding, 1.2);
    fireEvent.touchEnd(document);

    expect(trigger).toHaveBeenCalledTimes(1);
    expect(sliding.closeOpened).toHaveBeenCalled();
  });

  it("still triggers when the item shifts up as a post above collapses", () => {
    const trigger = vi.fn();
    const { sliding } = renderSliding(trigger);
    mockRect(sliding, 300);

    fireEvent.touchStart(sliding, { touches: [{ clientY: 360 }] });
    mockRect(sliding, 50);
    emitDrag(sliding, 1.2);
    fireEvent.touchEnd(document);

    expect(trigger).toHaveBeenCalledTimes(1);
  });

  it("cancels without triggering when the item jumps below the starting touch", () => {
    const trigger = vi.fn();
    const { sliding } = renderSliding(trigger);
    mockRect(sliding, 300);

    fireEvent.touchStart(sliding, { touches: [{ clientY: 360 }] });
    mockRect(sliding, 700);
    emitDrag(sliding, 1.2);
    fireEvent.touchEnd(document);

    expect(trigger).not.toHaveBeenCalled();
    expect(sliding.closeOpened).toHaveBeenCalled();
  });

  it("cancels without triggering on touchcancel", () => {
    const trigger = vi.fn();
    const { sliding } = renderSliding(trigger);
    mockRect(sliding, 300);

    fireEvent.touchStart(sliding, { touches: [{ clientY: 360 }] });
    emitDrag(sliding, 1.2);
    fireEvent.touchCancel(document);
    fireEvent.touchEnd(document);

    expect(trigger).not.toHaveBeenCalled();
    expect(sliding.closeOpened).toHaveBeenCalled();
  });

  it("cleans up document listeners on unmount", () => {
    const trigger = vi.fn();
    const { sliding, unmount } = renderSliding(trigger);
    mockRect(sliding, 300);

    fireEvent.touchStart(sliding, { touches: [{ clientY: 360 }] });
    emitDrag(sliding, 1.2);
    unmount();
    fireEvent.touchEnd(document);

    expect(trigger).not.toHaveBeenCalled();
  });
});
