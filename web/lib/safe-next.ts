/**
 * Where to send someone after signing in: only a path on this site. Rejects other sites in any
 * spelling a browser accepts ("//evil.com", "/\evil.com", "/%5Cevil.com", tabs or newlines inside),
 * and anything that isn't a single string (a repeated ?next= arrives as an array).
 */
export function safeNext(v: unknown): string {
  if (typeof v !== "string" || v.length > 512) return "/";
  if (!v.startsWith("/") || v.startsWith("//")) return "/";
  let decoded = v;
  try {
    decoded = decodeURIComponent(v);
  } catch {
    return "/";
  }
  if (/[\\\u0000-\u001f\u007f]/.test(v) || /[\\\u0000-\u001f\u007f]/.test(decoded) || decoded.startsWith("//")) return "/";
  return v;
}
