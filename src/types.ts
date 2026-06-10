export type EventName =
  | "page_viewed"
  | "cta_clicked"
  | "signup_started"
  | "signup_completed"
  | "onboarding_step_completed"
  | "onboarding_completed";

export type VariantId = "A" | "B";

export type AppView =
  | "dashboard"
  | "landing"
  | "signup"
  | "experiments"
  | "seo"
  | "analyst";

export interface GrowthEvent {
  id: string;
  name: EventName;
  timestamp: string;
  visitorId: string;
  sessionId: string;
  experimentId?: string;
  variantId?: VariantId;
  metadata?: Record<string, string | number | boolean>;
}

export interface ExperimentVariant {
  id: VariantId;
  headline: string;
  subheadline: string;
  cta: string;
  allocation: number;
}

export interface Experiment {
  id: string;
  name: string;
  status: "active" | "draft" | "paused";
  hypothesis: string;
  primaryMetric: EventName;
  variants: ExperimentVariant[];
  updatedAt: string;
}

export interface SeoFaq {
  question: string;
  answer: string;
}

export interface SeoConfig {
  title: string;
  metaDescription: string;
  canonicalUrl: string;
  audience: string;
  faqs: SeoFaq[];
}

export interface FunnelStepMetric {
  key: string;
  label: string;
  eventName: EventName;
  count: number;
  previousCount?: number;
  conversionFromPrevious: number;
  dropOffFromPrevious: number;
}

export interface VariantPerformance {
  variantId: VariantId;
  visitors: number;
  ctaClicks: number;
  signupStarts: number;
  signupCompletions: number;
  onboardingCompletions: number;
  signupConversionRate: number;
  onboardingConversionRate: number;
}

export interface FunnelMetrics {
  totals: {
    pageViews: number;
    ctaClicks: number;
    signupStarts: number;
    signupCompletions: number;
    onboardingStepCompletions: number;
    onboardingCompletions: number;
  };
  funnel: FunnelStepMetric[];
  conversionRate: number;
  dropOffRate: number;
  signupCompletionRate: number;
  onboardingCompletionRate: number;
  variantPerformance: VariantPerformance[];
  recentEvents: GrowthEvent[];
  dailyTrend: Array<{
    date: string;
    pageViews: number;
    signupCompletions: number;
    onboardingCompletions: number;
  }>;
}
