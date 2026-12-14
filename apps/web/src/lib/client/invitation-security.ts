export function invitationSignInHref(): string {
  return "/login?role=client&next=%2Faccept-invite";
}

export function invitationUrlWithoutToken(rawUrl: string): string {
  const url = new URL(rawUrl);
  url.searchParams.delete("token");
  if (url.hash) {
    const hash = new URLSearchParams(url.hash.slice(1));
    if (hash.has("token")) {
      hash.delete("token");
      url.hash = hash.toString() ? `#${hash.toString()}` : "";
    }
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export interface InvitationExchangeContext {
  exchangeId: string;
  expiresAt: number;
}

export interface SessionStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const EXCHANGE_CONTEXT_KEY = "clarivo.invitation.exchange.v1";
export const INVITATION_EXCHANGE_MAX_AGE_MS = 15 * 60 * 1000;
const CONNECTION_EXCHANGE_KEY = "clarivo.connection.exchange.v1";
const INTAKE_EXCHANGE_KEY = "clarivo.intake.exchange.v1";

type SecureLinkKind = "connection" | "intake";

export function saveSecureLinkExchange(
  storage: SessionStorageLike,
  kind: SecureLinkKind,
  exchangeId: string,
  expiresAt = Date.now() + INVITATION_EXCHANGE_MAX_AGE_MS,
): void {
  storage.setItem(
    kind === "connection" ? CONNECTION_EXCHANGE_KEY : INTAKE_EXCHANGE_KEY,
    JSON.stringify({ exchangeId, expiresAt }),
  );
}

export function readSecureLinkExchange(
  storage: SessionStorageLike,
  kind: SecureLinkKind,
  now = Date.now(),
): InvitationExchangeContext | null {
  const key = kind === "connection" ? CONNECTION_EXCHANGE_KEY : INTAKE_EXCHANGE_KEY;
  const raw = storage.getItem(key);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<InvitationExchangeContext>;
    if (
      typeof value.exchangeId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.exchangeId) ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= now
    ) {
      storage.removeItem(key);
      return null;
    }
    return { exchangeId: value.exchangeId, expiresAt: Math.min(value.expiresAt, now + INVITATION_EXCHANGE_MAX_AGE_MS) };
  } catch {
    storage.removeItem(key);
    return null;
  }
}

export function clearSecureLinkExchange(storage: SessionStorageLike, kind: SecureLinkKind): void {
  storage.removeItem(kind === "connection" ? CONNECTION_EXCHANGE_KEY : INTAKE_EXCHANGE_KEY);
}

export function beginInvitationExchange(
  storage: SessionStorageLike,
  exchangeId: string,
  now = Date.now(),
): InvitationExchangeContext {
  const context = { exchangeId, expiresAt: now + INVITATION_EXCHANGE_MAX_AGE_MS };
  storage.setItem(EXCHANGE_CONTEXT_KEY, JSON.stringify(context));
  return context;
}

export function readInvitationExchange(
  storage: SessionStorageLike,
  now = Date.now(),
): InvitationExchangeContext | null {
  const raw = storage.getItem(EXCHANGE_CONTEXT_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<InvitationExchangeContext>;
    if (
      typeof value.exchangeId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.exchangeId) ||
      typeof value.expiresAt !== "number" ||
      value.expiresAt <= now
    ) {
      storage.removeItem(EXCHANGE_CONTEXT_KEY);
      return null;
    }
    return { exchangeId: value.exchangeId, expiresAt: value.expiresAt };
  } catch {
    storage.removeItem(EXCHANGE_CONTEXT_KEY);
    return null;
  }
}

export function updateInvitationExchangeExpiry(
  storage: SessionStorageLike,
  exchangeId: string,
  serverExpiresAt: string,
  now = Date.now(),
): InvitationExchangeContext | null {
  const current = readInvitationExchange(storage, now);
  const serverExpiry = Date.parse(serverExpiresAt);
  if (!current || current.exchangeId !== exchangeId || !Number.isFinite(serverExpiry)) return null;
  const expiresAt = Math.min(current.expiresAt, serverExpiry);
  if (expiresAt <= now) {
    storage.removeItem(EXCHANGE_CONTEXT_KEY);
    return null;
  }
  const updated = { exchangeId, expiresAt };
  storage.setItem(EXCHANGE_CONTEXT_KEY, JSON.stringify(updated));
  return updated;
}

export function clearInvitationExchange(storage: SessionStorageLike): void {
  storage.removeItem(EXCHANGE_CONTEXT_KEY);
}
