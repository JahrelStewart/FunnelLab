import { describe, expect, it } from "vitest";
import { assignVariant, defaultExperiment, explainAssignment } from "../lib/experiments";

describe("A/B assignment", () => {
  it("assigns the same visitor to the same variant every time", () => {
    const visitorId = "stable-visitor-184";

    expect(assignVariant(visitorId, defaultExperiment)).toBe(assignVariant(visitorId, defaultExperiment));
    expect(explainAssignment(visitorId, defaultExperiment).variantId).toBe(assignVariant(visitorId, defaultExperiment));
  });

  it("keeps a 50/50 experiment close to an even split across many visitors", () => {
    const sample = Array.from({ length: 1000 }, (_, index) => `visitor-${index}`);
    const counts = sample.reduce(
      (accumulator, visitorId) => {
        accumulator[assignVariant(visitorId, defaultExperiment)] += 1;
        return accumulator;
      },
      { A: 0, B: 0 }
    );

    expect(counts.A).toBeGreaterThan(430);
    expect(counts.A).toBeLessThan(570);
    expect(counts.A + counts.B).toBe(1000);
  });

  it("honors variant allocation changes", () => {
    const experiment = {
      ...defaultExperiment,
      variants: defaultExperiment.variants.map((variant) =>
        variant.id === "A" ? { ...variant, allocation: 100 } : { ...variant, allocation: 0 }
      )
    };

    expect(assignVariant("any-visitor", experiment)).toBe("A");
  });
});
