const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function parseApiJson<T>(resp: Response, fallbackMessage: string): Promise<T> {
  const contentType = resp.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    if (!resp.ok) {
      throw new Error(
        `${fallbackMessage} (HTTP ${resp.status}). Make sure the app backend is deployed and reachable.`
      );
    }
    throw new Error("Received an unexpected non-JSON response from the translation server.");
  }

  const data = (await resp.json()) as T & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || fallbackMessage);
  }
  return data;
}
