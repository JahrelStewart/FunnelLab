import type { Experiment, GrowthEvent, VariantId, VariantPerformance } from "../types";
import { hashString } from "./random";

export const defaultExperiment: Experiment = {
  id: "exp_signup_hero_2026",
  name: "Signup hero value proposition",
  status: "active",
  hypothesis:
    "A proof-led headline will increase signup completions by reducing uncertainty before the first CTA.",
  primaryMetric: "signup_completed",
  updatedAt: "2026-06-04T09:00:00.000Z",
  variants: [
    {
      id: "A",
      headline: "Turn every signup into a measured growth loop",
      subheadline:
        "FunnelLab connects landing copy, onboarding behavior, and SEO/AEO readiness in one local workspace.",
      cta: "Start the signup",
      allocation: 50
    },
    {
      id: "B",
      headline: "Find the signup friction your analytics buries",
      subheadline:
        "A proof-first dashboard for A/B tests, onboarding drop-offs, search snippets, and answer-ready copy.",
      cta: "Fix the funnel",
      allocation: 50
    }
  ]
};

export function assignVariant(visitorId: string, experiment: Experiment): VariantId {
  const bucket = hashString(`${experiment.id}:${visitorId}`) % 100;
  const firstAllocation = experiment.variants[0]?.allocation ?? 50;
  return bucket < firstAllocation ? "A" : "B";
}

export function getVariant(experiment: Experiment, variantId: VariantId) {
  return experiment.variants.find((variant) => variant.id === variantId) ?? experiment.variants[0];
}

export function explainAssignment(visitorId: string, experiment: Experiment) {
  const bucket = hashString(`${experiment.id}:${visitorId}`) % 100;
  const variantId = assignVariant(visitorId, experiment);
  return {
    bucket,
    variantId,
    rule: `hash("${experiment.id}:${visitorId}") % 100 = ${bucket}; bucket < ${experiment.variants[0].allocation} maps to A`
  };
}

function uniqueVisitors(events: GrowthEvent[], variantId: VariantId, eventName: string): Set<string> {
  return new Set(
    events
      .filter((event) => event.variantId === variantId && event.name === eventName)
      .map((event) => event.visitorId)
  );
}

export function calculateVariantPerformance(events: GrowthEvent[]): VariantPerformance[] {
  return (["A", "B"] as VariantId[]).map((variantId) => {
    const visitors = uniqueVisitors(events, variantId, "page_viewed").size;
    const ctaClicks = uniqueVisitors(events, variantId, "cta_clicked").size;
    const signupStarts = uniqueVisitors(events, variantId, "signup_started").size;
    const signupCompletions = uniqueVisitors(events, variantId, "signup_completed").size;
    const onboardingCompletions = uniqueVisitors(events, variantId, "onboarding_completed").size;

    return {
      variantId,
      visitors,
      ctaClicks,
      signupStarts,
      signupCompletions,
      onboardingCompletions,
      signupConversionRate: visitors === 0 ? 0 : signupCompletions / visitors,
      onboardingConversionRate: signupCompletions === 0 ? 0 : onboardingCompletions / signupCompletions
    };
  });
}
