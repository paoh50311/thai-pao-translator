import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";

export const APP_PUBLIC_URL = "https://thai-pao.ai.studio";
export const APK_DOWNLOAD_URL =
  "https://github.com/paoh50311/thai-pao-translator/releases/download/latest/Thai-PaO-debug.apk";
export const APK_RELEASES_URL =
  "https://github.com/paoh50311/thai-pao-translator/releases/tag/latest";
export const CONTACT_EMAIL = "htunofficial9@gmail.com";
export const CONTACT_FACEBOOK_URL = "https://www.facebook.com/share/1DpDSV6zSV/";

export type ShareOutcome = "shared" | "copied" | "unavailable";

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    if (typeof document !== "undefined") {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand("copy");
      document.body.removeChild(textarea);
      return copied;
    }
  } catch {
    // Ignore fallback failure
  }

  return false;
}

export function formatTranslationShareText(
  sourceText: string,
  translatedText: string,
  phonetic?: string
): string {
  const parts = [`${sourceText.trim()} → ${translatedText.trim()}`];
  if (phonetic?.trim()) {
    parts.push(`(${phonetic.trim()})`);
  }
  parts.push(`Thai-PaO Translator: ${APP_PUBLIC_URL}`);
  return parts.join("\n");
}

export async function shareContent(options: {
  title: string;
  text: string;
  url?: string;
  dialogTitle?: string;
}): Promise<ShareOutcome> {
  const shareUrl = options.url || APP_PUBLIC_URL;

  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({
        title: options.title,
        text: options.text,
        url: shareUrl,
        dialogTitle: options.dialogTitle || options.title,
      });
      return "shared";
    }
  } catch {
    // Fall through to Web Share / clipboard if native share was cancelled or unavailable
  }

  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({
        title: options.title,
        text: options.text,
        url: shareUrl,
      });
      return "shared";
    }
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return "unavailable";
    }
  }

  const copied = await copyTextToClipboard(`${options.text}\n${shareUrl}`);
  return copied ? "copied" : "unavailable";
}

export function canTriggerNativeOrWebShare(): boolean {
  if (Capacitor.isNativePlatform()) {
    return true;
  }
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

export async function shareViaMessenger(options: {
  title: string;
  text: string;
  url?: string;
}): Promise<ShareOutcome> {
  const shareUrl = options.url || APP_PUBLIC_URL;
  await copyTextToClipboard(`${options.text}\n${shareUrl}`);

  if (Capacitor.isNativePlatform()) {
    try {
      await Share.share({
        title: options.title,
        text: options.text,
        url: shareUrl,
        dialogTitle: "Share via Facebook Messenger",
      });
      return "shared";
    } catch {
      return "copied";
    }
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: options.title,
        text: options.text,
        url: shareUrl,
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "unavailable";
      }
    }
  }

  return "copied";
}
