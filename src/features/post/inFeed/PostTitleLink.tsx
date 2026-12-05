import styles from "./PostTitleLink.module.css";

interface PostTitleLinkProps {
  href?: string;
  children: React.ReactNode;
}

/**
 * Wraps a feed post title in a real `<a>` so desktop middle-click, right-click,
 * and Cmd/Ctrl+click work even though the enclosing `IonItem` sets
 * `href={undefined}` to keep Firefox swipe-drag working.
 */
export default function PostTitleLink({ href, children }: PostTitleLinkProps) {
  if (!href) return children;

  return (
    <a
      className={styles.titleLink}
      href={href}
      draggable={false}
      onClick={(e) => {
        if (
          e.metaKey ||
          e.ctrlKey ||
          e.shiftKey ||
          e.altKey ||
          e.button !== 0
        ) {
          e.stopPropagation();
        }
      }}
    >
      {children}
    </a>
  );
}
