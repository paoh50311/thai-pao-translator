const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

const REQUEST_TIMEOUT_MS = 40000;

export async function postApiJson<T>(
  path: string,
  body: Record<string, unknown>,
  fallbackMessage: string
): Promise<T> {
  const sendOnce = async () => {
    const controller = new AbortController();
    let timer: number | undefined;
    try {
      const fetchPromise = fetch(apiUrl(path), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => {
          controller.abort();
          reject(new Error("REQUEST_TIMEOUT"));
        }, REQUEST_TIMEOUT_MS);
      });
      return await Promise.race([fetchPromise, timeoutPromise]);
    } catch (err) {
      const raw =
        err instanceof Error
          ? err.message
          : typeof err === "string"
            ? err
            : "";
      if (raw === "REQUEST_TIMEOUT" || raw.includes("aborted") || raw.includes("AbortError")) {
        throw new Error(
          "Translation request timed out. The server may be waking up — please tap Translate again."
        );
      }
      if (
        raw.includes("Failed to fetch") ||
        raw.includes("NetworkError") ||
        raw.includes("Load failed") ||
        raw.includes("Unable to resolve host") ||
        raw.includes("No address associated with hostname") ||
        raw.includes("Failed to connect") ||
        raw.includes("Network is unreachable") ||
        raw.includes("Software caused connection abort") ||
        raw.includes("timed out")
      ) {
        throw new Error(
          "Cannot connect to the translation server. Please check your Wi-Fi or mobile data connection and try again."
        );
      }
      throw new Error(raw || fallbackMessage);
    } finally {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }
    }
  };

  let resp = await sendOnce();
  const contentType = resp.headers.get("content-type") || "";
  const isGatewayError =
    (resp.status === 502 || resp.status === 503 || resp.status === 504) &&
    !contentType.includes("application/json");
  if (isGatewayError) {
    await new Promise((resolve) => setTimeout(resolve, 900));
    resp = await sendOnce();
  }

  return parseApiJson<T>(resp, fallbackMessage);
}

export async function parseApiJson<T>(resp: Response, fallbackMessage: string): Promise<T> {
  const rawText = await resp.text();

  let data: (T & { error?: string }) | null = null;
  if (rawText && rawText.trim()) {
    try {
      data = JSON.parse(rawText) as T & { error?: string };
    } catch {
      data = null;
    }
  }

  if (data !== null) {
    if (!resp.ok) {
      throw new Error(data.error || fallbackMessage);
    }
    return data;
  }

  if (resp.status === 502 || resp.status === 503 || resp.status === 504) {
    throw new Error("Translation server is waking up or busy. Please tap Translate again.");
  }

  if (!resp.ok) {
    throw new Error(
      `${fallbackMessage} (HTTP ${resp.status}). Make sure the app is published in AI Studio (Publish button).`
    );
  }

  throw new Error("Translation server is restarting or returned an unexpected response. Please tap Translate again.");
}
