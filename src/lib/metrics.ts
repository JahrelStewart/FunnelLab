import type { EventName, FunnelMetrics, FunnelStepMetric, GrowthEvent } from "../types";
import { calculateVariantPerformance } from "./experiments";

const FUNNEL_STEPS: Array<{ key: keyof FunnelMetrics["totals"]; label: string; eventName: EventName }> = [
  { key: "pageViews", label: "Page views", eventName: "page_viewed" },
  { key: "ctaClicks", label: "CTA clicks", eventName: "cta_clicked" },
  { key: "signupStarts", label: "Signup starts", eventName: "signup_started" },
  { key: "signupCompletions", label: "Signup completions", eventName: "signup_completed" },
  { key: "onboardingCompletions", label: "Onboarding completions", eventName: "onboarding_completed" }
];

function rate(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

function countEvents(events: GrowthEvent[], eventName: EventName): number {
  return events.filter((event) => event.name === eventName).length;
}

export function percentage(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

export function calculateFunnelMetrics(events: GrowthEvent[]): FunnelMetrics {
  const totals = {
    pageViews: countEvents(events, "page_viewed"),
    ctaClicks: countEvents(events, "cta_clicked"),
    signupStarts: countEvents(events, "signup_started"),
    signupCompletions: countEvents(events, "signup_completed"),
    onboardingStepCompletions: countEvents(events, "onboarding_step_completed"),
    onboardingCompletions: countEvents(events, "onboarding_completed")
  };

  const funnel = FUNNEL_STEPS.map<FunnelStepMetric>((step, index) => {
    const count = totals[step.key];
    const previousCount = index === 0 ? undefined : totals[FUNNEL_STEPS[index - 1].key];
    const conversionFromPrevious = previousCount === undefined ? 1 : rate(count, previousCount);
    return {
      key: step.key,
      label: step.label,
      eventName: step.eventName,
      count,
      previousCount,
      conversionFromPrevious,
      dropOffFromPrevious: previousCount === undefined ? 0 : 1 - conversionFromPrevious
    };
  });

  const dailyMap = new Map<
    string,
    { date: string; pageViews: number; signupCompletions: number; onboardingCompletions: number }
  >();

  events.forEach((event) => {
    const date = event.timestamp.slice(0, 10);
    const current =
      dailyMap.get(date) ??
      {
        date,
        pageViews: 0,
        signupCompletions: 0,
        onboardingCompletions: 0
      };

    if (event.name === "page_viewed") current.pageViews += 1;
    if (event.name === "signup_completed") current.signupCompletions += 1;
    if (event.name === "onboarding_completed") current.onboardingCompletions += 1;
    dailyMap.set(date, current);
  });

  return {
    totals,
    funnel,
    conversionRate: rate(totals.signupCompletions, totals.pageViews),
    dropOffRate: 1 - rate(totals.onboardingCompletions, totals.pageViews),
    signupCompletionRate: rate(totals.signupCompletions, totals.signupStarts),
    onboardingCompletionRate: rate(totals.onboardingCompletions, totals.signupCompletions),
    variantPerformance: calculateVariantPerformance(events),
    recentEvents: [...events]
      .sort((left, right) => right.timestamp.localeCompare(left.timestamp))
      .slice(0, 12),
    dailyTrend: Array.from(dailyMap.values()).sort((left, right) => left.date.localeCompare(right.date))
  };
}

export function identifyLargestDropOff(metrics: FunnelMetrics): FunnelStepMetric {
  return metrics.funnel
    .filter((step) => step.previousCount !== undefined)
    .sort((left, right) => right.dropOffFromPrevious - left.dropOffFromPrevious)[0];
}
