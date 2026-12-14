import { describe, expect, it } from "vitest";
import {
  beginInvitationExchange,
  clearInvitationExchange,
  invitationSignInHref,
  invitationUrlWithoutToken,
  readInvitationExchange,
  readSecureLinkExchange,
  saveSecureLinkExchange,
  clearSecureLinkExchange,
  updateInvitationExchangeExpiry,
  type SessionStorageLike,
} from "../invitation-security";

describe("invitation credential URL handling", () => {
  it("removes the bearer token while preserving non-sensitive route context", () => {
    expect(
      invitationUrlWithoutToken("https://clarivo.test/accept-invite?token=secret-value&source=email#continue"),
    ).toBe("/accept-invite?source=email#continue");
  });

  it("removes tokens from fragments as well as legacy query links", () => {
    expect(invitationUrlWithoutToken("https://clarivo.test/client/intake#token=secret-value")).toBe("/client/intake");
    expect(invitationUrlWithoutToken("https://clarivo.test/client/intake?projectId=p1#token=secret-value")).toBe(
      "/client/intake?projectId=p1",
    );
  });

  it("does not put the invitation token in the login redirect", () => {
    const login = new URL(invitationSignInHref(), "https://clarivo.test");
    expect(login.searchParams.get("role")).toBe("client");
    expect(login.searchParams.get("next")).toBe("/accept-invite");
    expect(login.search).not.toContain("token");
  });

  it("keeps only a tab-scoped exchange selector and cleans it at expiry or acceptance", () => {
    const values = new Map<string, string>();
    const storage: SessionStorageLike = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
      removeItem: (key) => void values.delete(key),
    };
    const exchangeId = "d9428888-122b-4d6a-9f44-6f6ac22f1c43";
    const start = beginInvitationExchange(storage, exchangeId, 1_000);
    expect(start.exchangeId).toBe(exchangeId);
    expect(readInvitationExchange(storage, 2_000)).toEqual(start);
    expect(updateInvitationExchangeExpiry(storage, exchangeId, new Date(60_000).toISOString(), 2_000)).toEqual({
      exchangeId,
      expiresAt: 60_000,
    });
    expect(readInvitationExchange(storage, 60_000)).toBeNull();
    expect(values.size).toBe(0);
    beginInvitationExchange(storage, exchangeId, 1_000);
    clearInvitationExchange(storage);
    expect(values.size).toBe(0);
  });

  it("stores secure developer and intake exchange selectors only in tab-scoped storage", () => {
    const values = new Map<string, string>();
    const storage: SessionStorageLike = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
      removeItem: (key) => void values.delete(key),
    };
    const id = "d9428888-122b-4d6a-9f44-6f6ac22f1c43";
    saveSecureLinkExchange(storage, "connection", id, 50_000);
    expect(readSecureLinkExchange(storage, "connection", 10_000)?.exchangeId).toBe(id);
    expect(readSecureLinkExchange(storage, "connection", 50_000)).toBeNull();
    saveSecureLinkExchange(storage, "intake", id, 50_000);
    clearSecureLinkExchange(storage, "intake");
    expect(readSecureLinkExchange(storage, "intake")).toBeNull();
    expect(values.size).toBe(0);
  });
});
