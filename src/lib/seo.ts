import type { FunnelMetrics, SeoConfig } from "../types";
import { identifyLargestDropOff, percentage } from "./metrics";

export function buildStructuredData(config: SeoConfig) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: config.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer
      }
    }))
  };
}

export function generateSeoSuggestions(config: SeoConfig, metrics: FunnelMetrics): string[] {
  const largestDropOff = identifyLargestDropOff(metrics);
  const titleNeedsSpecificity = !/signup|seo|a\/b|growth/i.test(config.title);
  const metaNeedsOutcome = config.metaDescription.length < 130;

  return [
    titleNeedsSpecificity
      ? "Add one measurable noun to the title, such as signup, A/B test, SEO, or onboarding."
      : "Keep the title outcome-led and trim only if it exceeds the visible search preview.",
    metaNeedsOutcome
      ? "Expand the meta description with the exact audience and the primary outcome."
      : `Mention the current ${percentage(largestDropOff.dropOffFromPrevious)} drop-off around ${largestDropOff.label.toLowerCase()} in a test page variant.`,
    `Create one FAQ that answers why ${config.audience.split(",")[0]} teams should trust the tracking model.`,
    "Use the CTA phrase in one answer block so search and answer surfaces reinforce the landing page promise."
  ];
}

export function generateAnalystRecommendations(metrics: FunnelMetrics): string[] {
  const largestDropOff = identifyLargestDropOff(metrics);
  const bestVariant = [...metrics.variantPerformance].sort(
    (left, right) => right.signupConversionRate - left.signupConversionRate
  )[0];
  const weakOnboarding = metrics.onboardingCompletionRate < 0.75;

  return [
    `Prioritize ${largestDropOff.label.toLowerCase()}: this stage is losing ${percentage(
      largestDropOff.dropOffFromPrevious
    )} of the previous cohort.`,
    `Route more qualitative review to variant ${bestVariant.variantId}; it is converting signup completions at ${percentage(
      bestVariant.signupConversionRate
    )}.`,
    weakOnboarding
      ? "Test a shorter onboarding path with one fewer commitment before activation."
      : "Protect onboarding completion before chasing more top-of-funnel volume.",
    "Write a variant that replaces broad benefit copy with proof of reduced decision time."
  ];
}
