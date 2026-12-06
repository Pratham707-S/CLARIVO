import { describe, expect, it } from "vitest";
import { requestedClientProjectId, selectClientProject } from "../select-client-project";

const projects = [
  { id: "owner", name: "Owner project", createdAt: "2026-12-06T00:00:00.000Z", role: "OWNER" },
  { id: "client-a", name: "Client A", createdAt: "2026-12-06T00:00:00.000Z", role: "CLIENT" },
  { id: "client-b", name: "Client B", createdAt: "2026-12-06T00:00:00.000Z", role: "CLIENT" },
];

describe("selectClientProject", () => {
  it("reads a project selection from the current route", () => {
    expect(requestedClientProjectId("https://example.test/client/actions?projectId=client-b")).toBe("client-b");
    expect(requestedClientProjectId("https://example.test/client/actions")).toBeNull();
  });

  it("honors the authorized project from the URL", () => {
    expect(selectClientProject(projects, "client-b")?.id).toBe("client-b");
  });

  it("does not select an owner project when a client project exists", () => {
    expect(selectClientProject(projects, "owner")?.id).toBe("client-a");
  });

  it("falls back to the requested project when no client role is present", () => {
    expect(selectClientProject([projects[0]!], "owner")?.id).toBe("owner");
  });
});
