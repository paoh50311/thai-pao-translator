import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  type AdMobBannerSize,
} from "@capacitor-community/admob";

/**
 * Thai-PaO Google AdMob configuration.
 * Uses the live Thai-PaO AdMob IDs directly in production builds
 * (and can optionally be overridden via ADMOB_APP_ID / ADMOB_BANNER_ID in GitHub Variables).
 */
export const ADMOB_CONFIG = {
  appId: (
    import.meta.env.VITE_ADMOB_APP_ID ||
    "ca-app-pub-1696889196958891~9193745452"
  ).trim(),
  bannerAdUnitId: (
    import.meta.env.VITE_ADMOB_BANNER_ID ||
    "ca-app-pub-1696889196958891/8863727910"
  ).trim(),
} as const;

// Google's official Android test Banner Ad Unit ID (prevents crashes & policy errors while placeholders are set)
const GOOGLE_ANDROID_TEST_BANNER_ID = "ca-app-pub-3940256099942544/6300978111";
const LIVE_APP_ID_REGEX = /^ca-app-pub-\d{16}~\d{10}$/;
const LIVE_BANNER_ID_REGEX = /^ca-app-pub-\d{16}\/\d{10}$/;
const DEFAULT_ADAPTIVE_BANNER_HEIGHT_PX = 60;
const RETRY_DELAY_MS = 45_000;

export const HAS_LIVE_ADMOB_IDS =
  LIVE_APP_ID_REGEX.test(ADMOB_CONFIG.appId) &&
  LIVE_BANNER_ID_REGEX.test(ADMOB_CONFIG.bannerAdUnitId);

export const RESOLVED_BANNER_AD_UNIT_ID = HAS_LIVE_ADMOB_IDS
  ? ADMOB_CONFIG.bannerAdUnitId
  : GOOGLE_ANDROID_TEST_BANNER_ID;

export const IS_ADMOB_TEST_MODE = !HAS_LIVE_ADMOB_IDS;

export type AdMobBannerStatus = "idle" | "loading" | "loaded" | "failed";

let sdkInitialized = false;

function setBannerHeightCssVar(heightPx: number) {
  if (typeof document === "undefined") return;
  const clamped = Math.max(0, Math.round(heightPx));
  document.documentElement.style.setProperty(
    "--admob-banner-height",
    `${clamped}px`
  );
}

/**
 * Initializes the Google AdMob SDK and mounts an anchored bottom adaptive banner
 * on native Android/iOS builds. Safely no-ops on web browsers and swallows SDK
 * load errors so core translation features are never impacted.
 */
export function startAdMobBanner(
  onStatusChange?: (status: AdMobBannerStatus, heightPx: number) => void
): () => void {
  if (typeof window === "undefined" || !Capacitor.isNativePlatform()) {
    setBannerHeightCssVar(0);
    onStatusChange?.("idle", 0);
    return () => {};
  }

  let disposed = false;
  let retryTimer: number | undefined;
  let currentHeight = DEFAULT_ADAPTIVE_BANNER_HEIGHT_PX;
  const listeners: PluginListenerHandle[] = [];

  const updateState = (status: AdMobBannerStatus, heightPx: number) => {
    if (disposed) return;
    currentHeight = Math.max(0, Math.round(heightPx));
    setBannerHeightCssVar(currentHeight);
    onStatusChange?.(status, currentHeight);
  };

  const clearRetryTimer = () => {
    if (retryTimer !== undefined) {
      window.clearTimeout(retryTimer);
      retryTimer = undefined;
    }
  };

  const showBannerSafely = async () => {
    if (disposed) return;
    try {
      await AdMob.showBanner({
        adId: RESOLVED_BANNER_AD_UNIT_ID,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: IS_ADMOB_TEST_MODE,
      });
    } catch {
      updateState("failed", 0);
      scheduleRetry();
    }
  };

  const scheduleRetry = () => {
    clearRetryTimer();
    if (disposed) return;
    retryTimer = window.setTimeout(() => {
      if (disposed) return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      showBannerSafely().catch(() => {});
    }, RETRY_DELAY_MS);
  };

  const handleOnline = () => {
    if (disposed || currentHeight > 0) return;
    showBannerSafely().catch(() => {});
  };

  const initAndMount = async () => {
    // Gracefully reserve standard banner height while the SDK initializes to prevent button jumps/overlap
    updateState("loading", DEFAULT_ADAPTIVE_BANNER_HEIGHT_PX);

    try {
      if (!sdkInitialized) {
        await AdMob.initialize({
          initializeForTesting: IS_ADMOB_TEST_MODE,
        });
        sdkInitialized = true;
      }

      if (disposed) return;

      const sizeHandle = await AdMob.addListener(
        BannerAdPluginEvents.SizeChanged,
        (size: AdMobBannerSize) => {
          const nextHeight =
            typeof size?.height === "number" && size.height > 0
              ? size.height
              : 0;
          if (nextHeight > 0) {
            updateState("loaded", nextHeight);
          } else {
            updateState("failed", 0);
          }
        }
      );
      listeners.push(sizeHandle);

      const loadedHandle = await AdMob.addListener(
        BannerAdPluginEvents.Loaded,
        () => {
          clearRetryTimer();
          updateState(
            "loaded",
            currentHeight > 0 ? currentHeight : DEFAULT_ADAPTIVE_BANNER_HEIGHT_PX
          );
        }
      );
      listeners.push(loadedHandle);

      const failedHandle = await AdMob.addListener(
        BannerAdPluginEvents.FailedToLoad,
        () => {
          updateState("failed", 0);
          scheduleRetry();
        }
      );
      listeners.push(failedHandle);

      if (disposed) {
        await Promise.all(listeners.map((h) => h.remove().catch(() => {})));
        return;
      }

      window.addEventListener("online", handleOnline);
      await showBannerSafely();
    } catch {
      // Never crash the app if AdMob initialization fails
      updateState("failed", 0);
    }
  };

  initAndMount().catch(() => {
    updateState("failed", 0);
  });

  return () => {
    disposed = true;
    clearRetryTimer();
    window.removeEventListener("online", handleOnline);
    setBannerHeightCssVar(0);
    for (const handle of listeners) {
      handle.remove().catch(() => {});
    }
    AdMob.removeBanner().catch(() => {});
  };
}
