export type PortalAccountRole = "CLIENT" | "DEVELOPER";

const clientRoots = ["/client", "/connect-developer", "/accept-invite"];
const developerRoots = ["/dashboard"];

function isWithin(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}

export function defaultPortalPath(role: PortalAccountRole): string {
  return role === "CLIENT" ? "/client/home" : "/dashboard";
}

export function roleAwareRedirect(
  rawNext: string | null,
  role: PortalAccountRole,
): { path: string; mismatched: boolean } {
  if (!rawNext) return { path: defaultPortalPath(role), mismatched: false };
  if (!rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.includes("\\"))
    return { path: defaultPortalPath(role), mismatched: true };

  let parsed: URL;
  try {
    parsed = new URL(rawNext, "https://clarivo.invalid");
  } catch {
    return { path: defaultPortalPath(role), mismatched: true };
  }
  if (parsed.origin !== "https://clarivo.invalid") return { path: defaultPortalPath(role), mismatched: true };

  const path = parsed.pathname;
  const isPublicPricing = path === "/pricing";
  const isPaidCheckoutReturn =
    isPublicPricing &&
    (parsed.searchParams.get("checkout") === "freelancer" || parsed.searchParams.get("checkout") === "agency") &&
    (parsed.searchParams.get("cycle") === "MONTHLY" || parsed.searchParams.get("cycle") === "YEARLY");
  const inClient = clientRoots.some((root) => isWithin(path, root));
  const inDeveloper = developerRoots.some((root) => isWithin(path, root));
  if (role === "CLIENT" && isPaidCheckoutReturn) {
    return { path: "/pricing?billingError=developer-required", mismatched: true };
  }
  if (
    (role === "CLIENT" && inDeveloper) ||
    (role === "DEVELOPER" && inClient) ||
    (!isPublicPricing && !inClient && !inDeveloper)
  )
    return { path: defaultPortalPath(role), mismatched: true };
  return { path: `${parsed.pathname}${parsed.search}${parsed.hash}`, mismatched: false };
}
