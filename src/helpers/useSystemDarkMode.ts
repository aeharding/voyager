import { App } from "@capacitor/app";
import { useEffect, useState } from "react";

import { getPlatform } from "#/helpers/device";

export const DARK_MEDIA_SELECTOR = "(prefers-color-scheme: dark)";

export default function useSystemDarkMode() {
  const [prefersDarkMode, setPrefersDarkMode] = useState(
    () => window.matchMedia(DARK_MEDIA_SELECTOR).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(DARK_MEDIA_SELECTOR);

    function syncDarkMode() {
      // Re-query matchMedia instead of relying solely on MediaQueryList change
      // events, which Android WebView can drop while the app is dozed.
      setPrefersDarkMode(window.matchMedia(DARK_MEDIA_SELECTOR).matches);
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        syncDarkMode();
      }
    }

    // Fallback to addListener/removeListener for older browser support
    // See https://github.com/aeharding/voyager/pull/264
    if (mediaQuery?.addEventListener) {
      mediaQuery.addEventListener("change", syncDarkMode);
    } else {
      mediaQuery.addListener(syncDarkMode);
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", syncDarkMode);

    let cancelled = false;
    let removeAppStateListener: (() => Promise<void>) | undefined;

    if (getPlatform() === "capacitor") {
      App.addListener("appStateChange", ({ isActive }) => {
        if (isActive) syncDarkMode();
      }).then((handle) => {
        if (cancelled) {
          handle.remove();
        } else {
          removeAppStateListener = () => handle.remove();
        }
      });
    }

    return () => {
      cancelled = true;
      removeAppStateListener?.();

      if (mediaQuery?.removeEventListener) {
        mediaQuery.removeEventListener("change", syncDarkMode);
      } else {
        mediaQuery.removeListener(syncDarkMode);
      }

      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", syncDarkMode);
    };
  }, []);

  return prefersDarkMode;
}
