import { describe, expect, it } from "vitest";
import { resolveClientInvitationTarget } from "../resolve-client-invitation";

describe("resolveClientInvitationTarget", () => {
  it("routes bare intake tokens to /client/intake", () => {
    expect(resolveClientInvitationTarget("tok_abc_123")).toBe("/client/intake?token=tok_abc_123");
  });

  it("extracts token from full /client/intake invitation URLs", () => {
    expect(resolveClientInvitationTarget("https://web-bice-rho-75.vercel.app/client/intake?token=demo_456")).toBe(
      "/client/intake?token=demo_456",
    );
  });

  it("preserves /accept-invite invitation URLs", () => {
    expect(resolveClientInvitationTarget("https://web-bice-rho-75.vercel.app/accept-invite?token=inv_789")).toBe(
      "/accept-invite?token=inv_789",
    );
    expect(resolveClientInvitationTarget("/accept-invite?token=inv_rel")).toBe("/accept-invite?token=inv_rel");
  });

  it("rejects empty or invalid inputs", () => {
    expect(resolveClientInvitationTarget("   ")).toBeNull();
    expect(resolveClientInvitationTarget("https://web-bice-rho-75.vercel.app/client/intake")).toBeNull();
    expect(resolveClientInvitationTarget("not a token with spaces")).toBeNull();
  });
});
