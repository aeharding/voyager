import type { CapacitorConfig } from "@capacitor/cli";
import { KeyboardResize } from "@capacitor/keyboard";

const config: CapacitorConfig = {
  appId: "app.vger.voyager",
  appName: "Voyager",
  appendUserAgent: "VoyagerApp/1.0", // Keep in sync with USER_AGENT in src/services/client.ts
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    Keyboard: {
      resize: KeyboardResize.Ionic,
    },
    SplashScreen: {
      launchShowDuration: 3_000,

      // Important: Without this, the status bar color is grey in light mode
      // https://github.com/ionic-team/capacitor-plugins/issues/1160
      launchFadeOutDuration: 0,
    },
    CapacitorHttp: {
      // Global shim is reverted in nativeFetch.ts
      enabled: true,
    },
    SystemBars: {
      initialViewportFitValueHint: "cover",
    },
  },
};

export default config;
