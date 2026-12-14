import { describe, expect, it } from "vitest";
import { fallbackProjectTitle, titleFromClientEvidence } from "../src/application/project-title.js";

describe("evidence-grounded project titles", () => {
  it("uses concise business titles for common discovery descriptions", () => {
    expect(fallbackProjectTitle("i want make som website for tution")).toBe("Tuition Website");
    expect(fallbackProjectTitle("I run a gym and need an app")).toBe("Gym App");
    expect(fallbackProjectTitle("Build an online clothing store")).toBe("Clothing Website");
  });

  it("falls back safely if title generation is missing or malformed and preserves grounded AI title", async () => {
    expect(await titleFromClientEvidence({}, "I run a gym")).toBe("Gym Website");
    expect(await titleFromClientEvidence({ projectTitle: async () => "" }, "I run a gym")).toBe("Gym Website");
    expect(await titleFromClientEvidence({ projectTitle: async () => "Gym Member Portal" }, "I run a gym")).toBe(
      "Gym Member Portal",
    );
    expect(await titleFromClientEvidence({ projectTitle: async () => "Pet Adoption Platform" }, "I run a gym")).toBe(
      "Gym Website",
    );
  });
});
