import { ImpactStyle } from "@capacitor/haptics";
import { IonItemSlidingCustomEvent, ItemSlidingCustomEvent } from "@ionic/core";
import { IonItemOption, IonItemOptions, IonItemSliding } from "@ionic/react";
import React, { useEffect, useRef, useState } from "react";

import { cx } from "#/helpers/css";
import useHapticFeedback from "#/helpers/useHapticFeedback";
import { OLongSwipeTriggerPointType } from "#/services/db/types";
import { useAppSelector } from "#/store";

import ActionContents from "./ActionContents";

import styles from "./SlidingItem.module.css";

export interface SlidingItemAction {
  /**
   * If `string`, it's passed to IonIcon as an icon value
   */
  icon: string;
  trigger: (e: TouchEvent | MouseEvent) => void;
  bgColor: string;
  slash?: boolean;
}

export type ActionList = [
  // short swipe action
  SlidingItemAction | undefined,
  // long swipe action
  SlidingItemAction | undefined,
];

export interface SlidingItemProps {
  className?: string;
  startActions: ActionList;
  endActions: ActionList;
  children?: React.ReactNode;
}

const FIRST_ACTION_RATIO = 1;
const SECOND_ACTION_RATIO_NORMAL = 1.75;
const SECOND_ACTION_RATIO_LATER = 2.5;

function getActiveItem(
  ratio: number,
  startActions: ActionList,
  endActions: ActionList,
  SECOND_ACTION_RATIO: number,
) {
  const hasNearSwipe = !!(ratio < 0 ? startActions[0] : endActions[0]);
  const hasFarSwipe = !!(ratio < 0 ? startActions[1] : endActions[1]);

  if (ratio < 0) {
    if (ratio < -SECOND_ACTION_RATIO && hasFarSwipe) return -2;
    if (ratio < -FIRST_ACTION_RATIO && hasNearSwipe) return -1;
  }

  if (ratio > SECOND_ACTION_RATIO && hasFarSwipe) return 2;
  if (ratio > FIRST_ACTION_RATIO && hasNearSwipe) return 1;
  return 0;
}

export default function SlidingItem({
  startActions,
  endActions,
  className,
  children,
}: SlidingItemProps) {
  const dragRef = useRef<ItemSlidingCustomEvent>(undefined);

  const vibrate = useHapticFeedback();
  const draggingRef = useRef(false);
  const startYRef = useRef<number | undefined>(undefined);
  const cleanupRef = useRef<(() => void) | undefined>(undefined);
  const longSwipeTriggerPoint = useAppSelector(
    (state) => state.gesture.swipe.longSwipeTriggerPoint,
  );

  const [activeItemIndex, _setActiveItemIndex] = useState<0 | 1 | 2 | -1 | -2>(
    0,
  );

  function setActiveItemIndex(activeItemIndex: 0 | 1 | 2 | -1 | -2) {
    _setActiveItemIndex(activeItemIndex);
    setStartAction(startActionsRef.current[currentStartActionIndexRef.current]);
    setEndAction(endActionsRef.current[currentEndActionIndexRef.current]);
  }

  const SECOND_ACTION_RATIO = (() => {
    switch (longSwipeTriggerPoint) {
      case OLongSwipeTriggerPointType.Normal:
        return SECOND_ACTION_RATIO_NORMAL;
      case OLongSwipeTriggerPointType.Later:
        return SECOND_ACTION_RATIO_LATER;
    }
  })();

  const activeActionRef = useRef(activeItemIndex);

  const cancelDrag = () => {
    cleanupRef.current?.();
    cleanupRef.current = undefined;
    draggingRef.current = false;
    startYRef.current = undefined;
    activeActionRef.current = 0;
    setActiveItemIndex(0);
    dragRef.current?.target.closeOpened();
  };

  const isDisplacedBelowTouch = (target: HTMLElement) => {
    const startY = startYRef.current;
    if (startY === undefined) return false;
    const rect = target.getBoundingClientRect();
    return rect.height > 0 && rect.top - startY > 8;
  };

  const onIonDrag = async (e: IonItemSlidingCustomEvent<unknown>) => {
    dragRef.current = e;

    if (!draggingRef.current) return;

    if (isDisplacedBelowTouch(e.target)) {
      cancelDrag();
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ratio = (e.detail as any).ratio;

    if (Math.round(ratio) === ratio) return;

    const activeItem = getActiveItem(
      ratio,
      startActions,
      endActions,
      SECOND_ACTION_RATIO,
    );

    setActiveItemIndex(activeItem);

    if (Math.abs(activeItem) > activeActionRef.current) {
      vibrate({ style: ImpactStyle.Light });
    }

    activeActionRef.current = Math.abs(activeItem) as 0 | 1 | 2;
  };

  /*
   * Start Actions
   */

  const canSwipeStart = startActions[0] || startActions[1];
  const canSwipeEnd = endActions[0] || endActions[1];

  const currentStartActionIndex = (() => {
    if (!startActions[1]) return 0;
    else if (!startActions[0]) return 1;
    else return activeItemIndex === -2 ? 1 : 0;
  })();

  const [startAction, setStartAction] = useState(
    startActions[currentStartActionIndex],
  );

  const currentStartActionIndexRef = useRef(currentStartActionIndex);

  useEffect(() => {
    currentStartActionIndexRef.current = currentStartActionIndex;
  });

  const startActionsRef = useRef(startActions);

  useEffect(() => {
    startActionsRef.current = startActions;
  });

  /*
   * End Actions
   */

  const currentEndActionIndex = (() => {
    if (!endActions[1]) return 0;
    else if (!endActions[0]) return 1;
    else return activeItemIndex === 2 ? 1 : 0;
  })();

  const [endAction, setEndAction] = useState(endActions[currentEndActionIndex]);

  const currentEndActionIndexRef = useRef(currentEndActionIndex);

  useEffect(() => {
    currentEndActionIndexRef.current = currentEndActionIndex;
  });

  const endActionsRef = useRef(endActions);

  useEffect(() => {
    endActionsRef.current = endActions;
  });

  const onDragStopRef = useRef<
    ((e: TouchEvent | MouseEvent) => void) | undefined
  >(undefined);
  const cancelDragRef = useRef(cancelDrag);

  useEffect(() => {
    cancelDragRef.current = cancelDrag;
    onDragStopRef.current = (e: TouchEvent | MouseEvent) => {
      if (!dragRef.current) return;
      if (!draggingRef.current) return;

      if (isDisplacedBelowTouch(dragRef.current.target)) {
        cancelDrag();
        return;
      }

      switch (activeItemIndex) {
        case 1:
        case 2:
          endActions[activeItemIndex - 1]?.trigger(e);
          break;
        case -1:
        case -2:
          startActions[-activeItemIndex - 1]?.trigger(e);
      }

      dragRef.current.target.closeOpened();
      draggingRef.current = false;
      startYRef.current = undefined;
      activeActionRef.current = 0;
    };
  });

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      cleanupRef.current = undefined;
    };
  }, []);

  const onDragStart = (e: React.TouchEvent | React.MouseEvent) => {
    cleanupRef.current?.();

    draggingRef.current = true;
    activeActionRef.current = 0;
    startYRef.current = "touches" in e ? e.touches[0]?.clientY : e.clientY;

    setActiveItemIndex(0);

    const onStop = (stopEvent: MouseEvent | TouchEvent) => {
      cleanup();
      onDragStopRef.current?.(stopEvent);
    };

    const onCancel = () => {
      cancelDragRef.current();
    };

    const cleanup = () => {
      document.removeEventListener("mouseup", onStop);
      document.removeEventListener("touchend", onStop);
      document.removeEventListener("touchcancel", onCancel);
      if (cleanupRef.current === cleanup) cleanupRef.current = undefined;
    };

    cleanupRef.current = cleanup;
    document.addEventListener("mouseup", onStop);
    document.addEventListener("touchend", onStop);
    document.addEventListener("touchcancel", onCancel);
  };

  const startItems = (() => {
    if (!canSwipeStart) return;

    const startActionColor = startActions[currentStartActionIndex]?.bgColor;

    return (
      <IonItemOptions side="start">
        <IonItemOption className={styles.itemOption} color={startActionColor}>
          <div
            className={cx(
              styles.optionContainer,
              activeItemIndex < 0 ? styles.optionContainerActive : undefined,
            )}
            slot="top"
          >
            <ActionContents action={startAction} />
          </div>
        </IonItemOption>
      </IonItemOptions>
    );
  })();

  const endItems = (() => {
    if (!canSwipeEnd) return;

    const endActionColor = endActions[currentEndActionIndex]?.bgColor;

    return (
      <IonItemOptions side="end">
        <IonItemOption className={styles.itemOption} color={endActionColor}>
          <div
            className={cx(
              styles.optionContainer,
              activeItemIndex > 0 ? styles.optionContainerActive : undefined,
            )}
            slot="top"
          >
            <ActionContents action={endAction} />
          </div>
        </IonItemOption>
      </IonItemOptions>
    );
  })();

  return (
    <IonItemSliding
      className={cx(styles.slidingItem, className)}
      onIonDrag={onIonDrag}
      onTouchStart={onDragStart}
      onMouseDown={onDragStart}
    >
      {startItems}

      {endItems}

      {children}
    </IonItemSliding>
  );
}
