import { IonContent } from "@ionic/react";

import { cx } from "#/helpers/css";

import styles from "./AppContent.module.css";

export function MaxWidthContainer(props: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...props} className={cx(styles.maxWidthSafeArea, props.className)} />
  );
}

export default function AppContent({
  children,
  scrollY,
  className,
  fullscreen = false,
  ...rest
}: React.ComponentProps<typeof IonContent>) {
  return (
    <IonContent
      style={{ width: "100%" }}
      scrollY={scrollY ?? false}
      fullscreen={fullscreen}
      {...rest}
    >
      <MaxWidthContainer className={className}>{children}</MaxWidthContainer>
    </IonContent>
  );
}
