import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { IndexedVirtuaItem, StackedVirtuaItem } from "./virtua";

describe("virtua item stacking", () => {
  it("stacks earlier StackedVirtuaItem entries above later ones", () => {
    const { container } = render(
      <>
        <StackedVirtuaItem index={0} style={{ position: "absolute", top: 0 }}>
          first
        </StackedVirtuaItem>
        <StackedVirtuaItem index={1} style={{ position: "absolute", top: 1 }}>
          second
        </StackedVirtuaItem>
      </>,
    );

    const first = container.children[0] as HTMLElement;
    const second = container.children[1] as HTMLElement;
    expect(Number(first.style.zIndex)).toBeGreaterThan(
      Number(second.style.zIndex),
    );
    expect(Number(second.style.zIndex)).toBeGreaterThan(0);
  });

  it("preserves data-index and explicit zIndex on IndexedVirtuaItem", () => {
    const { container } = render(
      <IndexedVirtuaItem
        index={3}
        style={{ position: "absolute", top: 10, zIndex: 42 }}
      >
        item
      </IndexedVirtuaItem>,
    );

    const el = container.firstElementChild as HTMLElement;
    expect(el.dataset.index).toBe("3");
    expect(el.style.zIndex).toBe("42");
  });
});
