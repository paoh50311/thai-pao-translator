import { Capacitor } from "@capacitor/core";
import { apiUrl } from "./api";
import { APK_DOWNLOAD_URL, APK_RELEASES_URL } from "./share";

const VERSION_JSON_URL =
  "https://github.com/paoh50311/thai-pao-translator/releases/download/latest/version.json";
const RELEASE_API_URL =
  "https://api.github.com/repos/paoh50311/thai-pao-translator/releases/tags/latest";

const parsedBuild = Number(import.meta.env.VITE_APP_BUILD_NUMBER || "");

export const IS_NATIVE_ANDROID =
  typeof window !== "undefined" && Capacitor.isNativePlatform();
export const CURRENT_APP_VERSION: string | null =
  import.meta.env.VITE_APP_VERSION || null;
export const CURRENT_BUILD_NUMBER: number | null =
  Number.isFinite(parsedBuild) && parsedBuild > 0 ? parsedBuild : null;

export interface ReleaseVersionInfo {
  versionName: string | null;
  versionCode: number | null;
  apkUrl: string;
  releaseUrl: string;
  apkSizeBytes: number | null;
  publishedAt: string | null;
}

export interface UpdateCheckResult {
  latest: ReleaseVersionInfo;
  hasUpdate: boolean;
  isUpToDate: boolean;
  webUpdateWaiting: boolean;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 10000): Promise<T> {
  const controller = new AbortController();
  let timer: number | undefined;
  try {
    const req = fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => {
        controller.abort();
        reject(new Error("TIMEOUT"));
      }, timeoutMs);
    });
    const resp = await Promise.race([req, timeout]);
    if (!resp.ok) {
      throw new Error(`HTTP_${resp.status}`);
    }
    return (await resp.json()) as T;
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

function normalizeVersionInfo(raw: Partial<ReleaseVersionInfo>): ReleaseVersionInfo {
  return {
    versionName: typeof raw.versionName === "string" ? raw.versionName : null,
    versionCode:
      typeof raw.versionCode === "number" && Number.isFinite(raw.versionCode)
        ? raw.versionCode
        : null,
    apkUrl: typeof raw.apkUrl === "string" && raw.apkUrl ? raw.apkUrl : APK_DOWNLOAD_URL,
    releaseUrl:
      typeof raw.releaseUrl === "string" && raw.releaseUrl
        ? raw.releaseUrl
        : APK_RELEASES_URL,
    apkSizeBytes:
      typeof raw.apkSizeBytes === "number" && Number.isFinite(raw.apkSizeBytes)
        ? raw.apkSizeBytes
        : null,
    publishedAt: typeof raw.publishedAt === "string" ? raw.publishedAt : null,
  };
}

async function fetchLatestReleaseInfo(forceFresh: boolean): Promise<ReleaseVersionInfo> {
  // 1. Try our cached backend endpoint first (avoids browser CORS & GitHub rate limits)
  try {
    const query = forceFresh ? "?fresh=1" : "";
    const data = await fetchJsonWithTimeout<Partial<ReleaseVersionInfo>>(
      apiUrl(`/api/app-version${query}`),
      9000
    );
    return normalizeVersionInfo(data);
  } catch {
    // Fall back below if backend is waking up or not republished yet
  }

  // 2. On native Android (CapacitorHttp bypasses CORS), read version.json directly
  if (IS_NATIVE_ANDROID) {
    try {
      const bust = forceFresh ? `?t=${Date.now()}` : "";
      const data = await fetchJsonWithTimeout<Partial<ReleaseVersionInfo>>(
        `${VERSION_JSON_URL}${bust}`,
        9000
      );
      return normalizeVersionInfo(data);
    } catch {
      // Fall back to GitHub Releases API
    }
  }

  // 3. Public GitHub Releases API (supports CORS in browsers too)
  const rel = await fetchJsonWithTimeout<{
    html_url?: string;
    published_at?: string;
    assets?: Array<{
      name?: string;
      size?: number;
      updated_at?: string;
      browser_download_url?: string;
    }>;
  }>(RELEASE_API_URL, 9000);

  const apkAsset =
    rel.assets?.find((a) => a.name === "Thai-PaO.apk") ??
    rel.assets?.find((a) => a.name?.endsWith(".apk"));

  return {
    versionName: null,
    versionCode: null,
    apkUrl: apkAsset?.browser_download_url || APK_DOWNLOAD_URL,
    releaseUrl: rel.html_url || APK_RELEASES_URL,
    apkSizeBytes: typeof apkAsset?.size === "number" ? apkAsset.size : null,
    publishedAt: apkAsset?.updated_at || rel.published_at || null,
  };
}

export async function checkForAppUpdate(forceFresh = false): Promise<UpdateCheckResult> {
  let webUpdateWaiting = false;

  if (!IS_NATIVE_ANDROID && typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        webUpdateWaiting = Boolean(reg.waiting);
      }
    } catch {
      // Ignore SW check failures
    }
  }

  const latest = await fetchLatestReleaseInfo(forceFresh);

  const canCompareCode =
    IS_NATIVE_ANDROID &&
    CURRENT_BUILD_NUMBER !== null &&
    latest.versionCode !== null;

  const hasUpdate = canCompareCode
    ? (latest.versionCode as number) > (CURRENT_BUILD_NUMBER as number)
    : webUpdateWaiting;

  const isUpToDate = canCompareCode
    ? (latest.versionCode as number) <= (CURRENT_BUILD_NUMBER as number)
    : false;

  return {
    latest,
    hasUpdate,
    isUpToDate,
    webUpdateWaiting,
  };
}

export async function activateWaitingWebUpdate(): Promise<void> {
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: "SKIP_WAITING" });
      }
    } catch {
      // Fall through to reload
    }
  }
  window.location.reload();
}

export function formatApkSize(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2)} MB`;
}

export function formatReleaseDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
