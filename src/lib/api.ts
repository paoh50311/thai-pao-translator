const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function postApiJson<T>(
  path: string,
  body: Record<string, unknown>,
  fallbackMessage: string
): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(apiUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : "";
    if (raw.includes("Failed to fetch") || raw.includes("NetworkError") || raw.includes("Load failed")) {
      throw new Error(
        "Cannot connect to the translation server. Make sure you have internet access and the app is published in AI Studio (Publish button)."
      );
    }
    throw new Error(raw || fallbackMessage);
  }

  return parseApiJson<T>(resp, fallbackMessage);
}

export async function parseApiJson<T>(resp: Response, fallbackMessage: string): Promise<T> {
  const rawText = await resp.text();

  try {
    const data = JSON.parse(rawText) as T & { error?: string };
    if (!resp.ok) {
      throw new Error(data.error || fallbackMessage);
    }
    return data;
  } catch (err) {
    if (err instanceof Error && !err.message.includes("JSON") && !err.message.includes("Unexpected token")) {
      throw err;
    }

    if (resp.status === 502 || resp.status === 503 || resp.status === 504) {
      throw new Error("Translation server is waking up or busy. Please tap Translate again.");
    }

    if (!resp.ok) {
      throw new Error(
        `${fallbackMessage} (HTTP ${resp.status}). Make sure the app is published in AI Studio (Publish button).`
      );
    }

    throw new Error("Translation server returned an unexpected response. Please try again.");
  }
}
