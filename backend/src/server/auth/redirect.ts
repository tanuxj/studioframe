/**
 * Only same-site relative paths are allowed as post-sign-in destinations, so a crafted link
 * cannot send someone to another site (open redirect). Anything else becomes the fallback.
 */
export function safeNext(value: unknown, fallback = "/home"): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 500) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  // control characters and anything that parses as a different origin
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  try {
    const url = new URL(value, "http://sf.invalid");
    if (url.origin !== "http://sf.invalid") return fallback;
  } catch {
    return fallback;
  }
  return value;
}
