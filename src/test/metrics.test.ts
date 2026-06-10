import { describe, expect, it } from "vitest";
import type { GrowthEvent } from "../types";
import { createEvent } from "../lib/events";
import { calculateFunnelMetrics, identifyLargestDropOff } from "../lib/metrics";

function event(name: GrowthEvent["name"], visitorId: string, minutes: number, variantId: "A" | "B" = "A") {
  return createEvent(
    {
      name,
      visitorId,
      sessionId: `${visitorId}-session`,
      experimentId: "test-experiment",
      variantId
    },
    new Date(Date.UTC(2026, 5, 4, 12, minutes)).toISOString()
  );
}

describe("funnel metric calculations", () => {
  it("counts tracked signup and onboarding events", () => {
    const events: GrowthEvent[] = [
      event("page_viewed", "v1", 0, "A"),
      event("cta_clicked", "v1", 1, "A"),
      event("signup_started", "v1", 2, "A"),
      event("signup_completed", "v1", 3, "A"),
      event("onboarding_step_completed", "v1", 4, "A"),
      event("onboarding_completed", "v1", 5, "A"),
      event("page_viewed", "v2", 6, "B"),
      event("cta_clicked", "v2", 7, "B"),
      event("signup_started", "v2", 8, "B"),
      event("page_viewed", "v3", 9, "A")
    ];

    const metrics = calculateFunnelMetrics(events);

    expect(metrics.totals.pageViews).toBe(3);
    expect(metrics.totals.ctaClicks).toBe(2);
    expect(metrics.totals.signupStarts).toBe(2);
    expect(metrics.totals.signupCompletions).toBe(1);
    expect(metrics.totals.onboardingStepCompletions).toBe(1);
    expect(metrics.totals.onboardingCompletions).toBe(1);
    expect(metrics.conversionRate).toBeCloseTo(1 / 3);
    expect(metrics.signupCompletionRate).toBeCloseTo(1 / 2);
    expect(metrics.dropOffRate).toBeCloseTo(2 / 3);
  });

  it("calculates variant conversion by unique visitors", () => {
    const events: GrowthEvent[] = [
      event("page_viewed", "a1", 0, "A"),
      event("signup_completed", "a1", 1, "A"),
      event("signup_completed", "a1", 2, "A"),
      event("page_viewed", "a2", 3, "A"),
      event("page_viewed", "b1", 4, "B")
    ];

    const metrics = calculateFunnelMetrics(events);
    const variantA = metrics.variantPerformance.find((variant) => variant.variantId === "A");
    const variantB = metrics.variantPerformance.find((variant) => variant.variantId === "B");

    expect(variantA?.visitors).toBe(2);
    expect(variantA?.signupCompletions).toBe(1);
    expect(variantA?.signupConversionRate).toBeCloseTo(0.5);
    expect(variantB?.signupConversionRate).toBe(0);
  });

  it("identifies the largest funnel drop-off", () => {
    const events: GrowthEvent[] = [
      event("page_viewed", "v1", 0),
      event("page_viewed", "v2", 1),
      event("page_viewed", "v3", 2),
      event("cta_clicked", "v1", 3),
      event("signup_started", "v1", 4),
      event("signup_completed", "v1", 5),
      event("onboarding_completed", "v1", 6)
    ];

    const largestDropOff = identifyLargestDropOff(calculateFunnelMetrics(events));

    expect(largestDropOff.label).toBe("CTA clicks");
    expect(largestDropOff.dropOffFromPrevious).toBeCloseTo(2 / 3);
  });
});
