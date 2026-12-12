export const DEMO_SESSION_STORAGE_KEY = "clarivo_demo_session";
export const DEMO_SANDBOX_STORAGE_KEY = "clarivo_demo_sandbox";

export type DemoRole = "DEVELOPER" | "CLIENT";

export interface DemoSandboxData {
  demo: true;
  sandboxTag: string;
  developer: {
    user: {
      id: string;
      email: string;
      name: string | null;
      role: "DEVELOPER";
      workspaceName: string | null;
      workspaceHandle: string | null;
    };
    sessionToken: string;
  };
  client: {
    user: {
      id: string;
      email: string;
      name: string | null;
      role: "CLIENT";
    };
    sessionToken: string;
  };
  project: {
    id: string;
    name: string;
  };
  sessionExpiresAt: string;
}

export interface ActiveDemoTabSession {
  demo: true;
  role: DemoRole;
  sessionToken: string;
  userId: string;
  userEmail: string;
  userName: string | null;
  projectId: string;
  projectName: string;
  sessionExpiresAt: string;
}

function isNotExpired(expiresAt: string | undefined): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  return Number.isFinite(ts) && ts > Date.now() + 30_000;
}

export function loadDemoSandbox(): DemoSandboxData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_SANDBOX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DemoSandboxData;
    if (
      !parsed?.demo ||
      !parsed.developer?.sessionToken ||
      !parsed.client?.sessionToken ||
      !isNotExpired(parsed.sessionExpiresAt)
    ) {
      window.localStorage.removeItem(DEMO_SANDBOX_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDemoSandbox(sandbox: DemoSandboxData): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(DEMO_SANDBOX_STORAGE_KEY, JSON.stringify(sandbox));
}

export function clearDemoSandbox(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(DEMO_SANDBOX_STORAGE_KEY);
  window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
}

export function getActiveDemoTabSession(): ActiveDemoTabSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveDemoTabSession>;
    if (!parsed?.demo || !parsed.sessionToken || !isNotExpired(parsed.sessionExpiresAt)) {
      return null;
    }
    if (parsed.role !== "DEVELOPER" && parsed.role !== "CLIENT") return null;
    return parsed as ActiveDemoTabSession;
  } catch {
    return null;
  }
}

export function activateDemoRoleInTab(sandbox: DemoSandboxData, role: DemoRole): ActiveDemoTabSession {
  const account = role === "DEVELOPER" ? sandbox.developer : sandbox.client;
  const session: ActiveDemoTabSession = {
    demo: true,
    role,
    sessionToken: account.sessionToken,
    userId: account.user.id,
    userEmail: account.user.email,
    userName: account.user.name,
    projectId: sandbox.project.id,
    projectName: sandbox.project.name,
    sessionExpiresAt: sandbox.sessionExpiresAt,
  };
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(DEMO_SESSION_STORAGE_KEY, JSON.stringify(session));
  }
  return session;
}

export function clearActiveDemoTabSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
}

export function readActiveDemoSessionToken(): string | null {
  return getActiveDemoTabSession()?.sessionToken ?? null;
}
