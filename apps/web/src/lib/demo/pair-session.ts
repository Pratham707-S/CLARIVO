import { clarivoApi } from "@/lib/api/endpoints";

const inFlightPairRedemptions = new Map<string, Promise<boolean>>();

/**
 * Redeems a `demoPair` & `demoRole` query-string pair before portal auth checks run.
 * Deduplicates concurrent calls for the same token and strips `demoPair`/`demoRole`
 * from the URL while preserving `projectId` and other parameters.
 */
export async function redeemDemoPairFromCurrentUrl(expectedRole?: "DEVELOPER" | "CLIENT"): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  const demoPair = params.get("demoPair")?.trim();
  const rawRole = params.get("demoRole")?.trim().toUpperCase();

  if (!demoPair || (rawRole !== "DEVELOPER" && rawRole !== "CLIENT")) {
    return false;
  }
  if (expectedRole && rawRole !== expectedRole) {
    return false;
  }

  const key = `${rawRole}:${demoPair}`;
  const existing = inFlightPairRedemptions.get(key);
  if (existing) {
    return existing;
  }

  const promise = (async () => {
    await clarivoApi.demo.enterSandbox(rawRole, demoPair);
    const nextParams = new URLSearchParams(window.location.search);
    nextParams.delete("demoPair");
    nextParams.delete("demoRole");
    const rest = nextParams.toString();
    const nextUrl = rest ? `${window.location.pathname}?${rest}` : window.location.pathname;
    window.history.replaceState({}, "", nextUrl);
    return true;
  })().finally(() => {
    inFlightPairRedemptions.delete(key);
  });

  inFlightPairRedemptions.set(key, promise);
  return promise;
}
