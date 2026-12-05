import { useMergedRef } from "@mantine/hooks";
import { CustomItemComponentProps, VListHandle } from "virtua";
import { Virtualizer, VList } from "virtua";

import { useAppPageVListHandleRef } from "./AppPage";

// Keep earlier items stacked above later ones so that when a preceding item is
// removed (e.g. a collapsed hidden post), the next item stays visually and
// interactively on top until virtua's ResizeObserver shifts subsequent items.
const MAX_ITEM_Z_INDEX = 1_000_000;

function withItemZIndex(style: React.CSSProperties, index: number) {
  return {
    ...style,
    zIndex: style.zIndex ?? Math.max(0, MAX_ITEM_Z_INDEX - index),
  };
}

/**
 * Default item wrapper for AppVList with descending z-index within VList's
 * isolated `contain: strict` stacking context.
 */
export function StackedVirtuaItem({
  children,
  index,
  style,
  ref,
}: CustomItemComponentProps) {
  return (
    <div ref={ref} style={withItemZIndex(style, index)}>
      {children}
    </div>
  );
}

/**
 * Add data-index to each item for programmatic scrolling
 */
export function IndexedVirtuaItem({
  children,
  index,
  style,
  ref,
}: CustomItemComponentProps) {
  return (
    <div ref={ref} style={withItemZIndex(style, index)} data-index={index}>
      {children}
    </div>
  );
}

/**
 * https://github.com/inokawa/virtua/releases/tag/0.47.0
 */
export function findStartIndex(virtuaRef: VListHandle) {
  return virtuaRef.findItemIndex(virtuaRef.scrollOffset);
}

/**
 * https://github.com/inokawa/virtua/releases/tag/0.47.0
 */
export function findEndIndex(virtuaRef: VListHandle) {
  return virtuaRef.findItemIndex(
    virtuaRef.scrollOffset + virtuaRef.viewportSize,
  );
}

export function AppVList({
  ref,
  item = StackedVirtuaItem,
  ...props
}: React.ComponentProps<typeof VList>) {
  const virtuaRef = useAppPageVListHandleRef();

  return <VList item={item} {...props} ref={useMergedRef(virtuaRef, ref)} />;
}

export function AppVirtualizer({
  ref,
  ...props
}: React.ComponentProps<typeof Virtualizer>) {
  const virtuaRef = useAppPageVListHandleRef();

  return <Virtualizer {...props} ref={useMergedRef(virtuaRef, ref)} />;
}
