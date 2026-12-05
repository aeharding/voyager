import { IonIcon, IonItem } from "@ionic/react";
import { chevronForward } from "ionicons/icons";

import CommentContainer from "#/features/comment/elements/CommentContainer";
import { PositionedContainer } from "#/features/comment/elements/PositionedContainer";
import { CommentNodeI } from "#/helpers/lemmy";
import { useBuildGeneralBrowseLink } from "#/helpers/routes";
import useRequiredParams from "#/helpers/useRequiredParams";

import CommentHr from "./CommentHr";

import commentStyles from "../Comment.module.css";
import styles from "./ContinueThread.module.css";

interface ContinueThreadProps {
  depth: number;
  absoluteDepth?: number;
  comment: CommentNodeI;
}

export default function ContinueThread({
  depth,
  absoluteDepth,
  comment,
}: ContinueThreadProps) {
  const { community, id: postId } = useRequiredParams<{
    community: string;
    id: string;
  }>();
  const buildGeneralBrowseLink = useBuildGeneralBrowseLink();

  return (
    <>
      <CommentHr depth={depth} />
      <IonItem
        className={commentStyles.commentItem}
        detail={false}
        routerLink={buildGeneralBrowseLink(
          `/c/${community}/comments/${postId}/thread/${comment.comment_view.comment.id}`,
        )}
      >
        <PositionedContainer
          depth={absoluteDepth === depth ? depth || 0 : (depth || 0) + 1}
        >
          <CommentContainer depth={absoluteDepth ?? depth ?? 0}>
            <div className={styles.moreRepliesBlock}>
              Continue Thread...
              <IonIcon icon={chevronForward} className={styles.chevronIcon} />
            </div>
          </CommentContainer>
        </PositionedContainer>
      </IonItem>
    </>
  );
}
