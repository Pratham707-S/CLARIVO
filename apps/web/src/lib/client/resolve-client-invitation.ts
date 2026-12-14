/**
 * Parses a client-provided invitation link or bare token into an in-app route.
 * Supports full URLs or relative paths for legacy query links and fragment-based secure links,
 * as well as bare invitation/intake tokens. Returns `null` if no valid target can be derived.
 */
export function resolveClientInvitationTarget(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const looksLikeUrlOrPath =
    /^https?:\/\//i.test(trimmed) || trimmed.startsWith("/") || trimmed.includes("?") || trimmed.includes("/");

  if (looksLikeUrlOrPath) {
    try {
      const parsed = new URL(trimmed, "https://clarivo.local");
      const token =
        parsed.searchParams.get("token")?.trim() || new URLSearchParams(parsed.hash.slice(1)).get("token")?.trim();
      const pathname = parsed.pathname.replace(/\/+$/, "");

      if (pathname === "/accept-invite" || pathname.endsWith("/accept-invite")) {
        if (!token) return null;
        return `/accept-invite#token=${encodeURIComponent(token)}`;
      }

      if (pathname === "/client/intake" || pathname.endsWith("/client/intake")) {
        if (!token) return null;
        return `/client/intake#token=${encodeURIComponent(token)}`;
      }

      if (token) {
        return `/client/intake#token=${encodeURIComponent(token)}`;
      }

      return null;
    } catch {
      return null;
    }
  }

  if (/\s/.test(trimmed)) return null;
  return `/client/intake#token=${encodeURIComponent(trimmed)}`;
}
