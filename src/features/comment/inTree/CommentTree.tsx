import Collapsible from "#/features/shared/Collapsible";
import { getOffsetTop, scrollIntoView } from "#/helpers/dom";
import { CommentNodeI } from "#/helpers/lemmy";
import useGetAppScrollable, {
  AppScrollable,
} from "#/helpers/useGetAppScrollable";
import { OTapToCollapseType } from "#/services/db/types";
import { useAppDispatch, useAppSelector } from "#/store";

import Comment, { type CommentHighlight } from "../Comment";
import { toggleCommentCollapseState } from "../commentSlice";
import CommentExpander from "./CommentExpander";
import CommentHr from "./CommentHr";
import ContinueThread from "./ContinueThread";

export const MAX_COMMENT_DEPTH = 10;

interface CommentTreeProps {
  comment: CommentNodeI;
  highlight?: CommentHighlight;
  first?: boolean;
  rootIndex: number;
  baseDepth: number;
}

interface CommentSubtreeProps {
  comment: CommentNodeI;
  highlight?: CommentHighlight;
  rootIndex: number;
  baseDepth: number;
  showMissing: boolean;
}

function CommentSubtree({
  comment,
  highlight,
  rootIndex,
  baseDepth,
  showMissing,
}: CommentSubtreeProps) {
  return (
    <>
      {comment.children.map((child) => (
        <CommentTree
          key={child.comment_view.comment.id}
          highlight={highlight}
          comment={child}
          rootIndex={rootIndex}
          baseDepth={baseDepth}
        />
      ))}
      {showMissing && comment.missing && comment.missing > 0 ? (
        <CommentExpander
          key={`${comment.comment_view.comment.id}--expand`}
          comment={comment.comment_view}
          depth={comment.absoluteDepth - baseDepth}
          absoluteDepth={comment.absoluteDepth}
          missing={comment.missing}
        />
      ) : null}
    </>
  );
}

export default function CommentTree({
  comment,
  highlight,
  first,
  rootIndex,
  baseDepth,
}: CommentTreeProps) {
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector(
    (state) =>
      state.comment.commentCollapsedById[comment.comment_view.comment.id],
  );
  const tapToCollapse = useAppSelector(
    (state) => state.settings.general.comments.tapToCollapse,
  );
  const getAppScrollable = useGetAppScrollable();

  const threadTargetId =
    highlight?.type === "commentInThread" ? highlight.commentId : undefined;

  // Comment context chains don't show missing for parents
  const showMissing = (() => {
    if (!threadTargetId) return true;

    if (
      comment.comment_view.comment.path.split(".").includes(`${threadTargetId}`)
    )
      return true;

    return false;
  })();

  function toggleCollapsed() {
    dispatch(toggleCommentCollapseState(comment.comment_view.comment.id));
  }

  if (
    comment.absoluteDepth - baseDepth > MAX_COMMENT_DEPTH &&
    comment.comment_view.comment.child_count >= 2
  ) {
    return (
      <ContinueThread
        depth={comment.absoluteDepth - baseDepth}
        absoluteDepth={comment.absoluteDepth}
        comment={comment}
      />
    );
  }

  const hasSubtree =
    comment.children.length > 0 ||
    (showMissing && !!comment.missing && comment.missing > 0);

  return (
    <>
      {!first && (
        <CommentHr
          depth={
            !comment.absoluteDepth
              ? 0
              : Math.max(1, comment.absoluteDepth - baseDepth)
          }
        />
      )}
      <Comment
        comment={comment.comment_view}
        highlight={highlight}
        depth={comment.absoluteDepth - baseDepth}
        absoluteDepth={comment.absoluteDepth}
        onClick={(e) => {
          if (
            tapToCollapse === OTapToCollapseType.Neither ||
            tapToCollapse === OTapToCollapseType.OnlyHeaders
          )
            return;

          toggleCollapsed();

          scrollCommentIntoViewIfNeeded(e.target, getAppScrollable());
        }}
        collapsed={collapsed}
        rootIndex={rootIndex}
      />
      {hasSubtree && (
        <Collapsible collapsed={!!collapsed} clampToViewport>
          <CommentSubtree
            comment={comment}
            highlight={highlight}
            rootIndex={rootIndex}
            baseDepth={baseDepth}
            showMissing={showMissing}
          />
        </Collapsible>
      )}
    </>
  );
}

export function scrollCommentIntoViewIfNeeded(
  target: EventTarget,
  activePage: AppScrollable | null | undefined,
) {
  if (!(target instanceof HTMLElement)) return;

  const scrollView = target.closest(".virtual-scroller");

  // get `<ion-item>` from `target`
  const item = target.closest("ion-item-sliding")?.querySelector("ion-item");

  if (!(scrollView instanceof HTMLElement) || !(item instanceof HTMLElement))
    return;

  // if top edge of comment is in view, return
  const itemScrollOffsetTop = getOffsetTop(item, scrollView);
  if (itemScrollOffsetTop > scrollView.scrollTop) return;

  if (activePage && !("querySelector" in activePage)) {
    // if virtual scrolling, use virtual scroll API

    // get root comment index
    const rootCommentContainer = target.closest("[data-index]");
    if (!(rootCommentContainer instanceof HTMLElement)) return;
    const rootIndex = +rootCommentContainer.getAttribute("data-index")!;

    // get comment's vertical offset from root comment
    const itemOffsetRootCommentTop = getOffsetTop(item, rootCommentContainer);

    activePage.scrollToIndex(rootIndex, {
      smooth: true,
      offset: itemOffsetRootCommentTop,
    });
  } else {
    // if not virtual scrolling, use typical scrollIntoView
    scrollIntoView(item);
  }
}
