export function buildQuery(params?: Record<string, unknown>): string {
  if (!params) return "";

  const sp = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;

    if (typeof value === "object") {
      const json = JSON.stringify(value);
      if (json !== "{}") {
        sp.set(key, json);
      }
    } else {
      sp.set(key, String(value));
    }
  }

  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}
