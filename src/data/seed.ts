import type { Experiment, SeoConfig } from "../types";
import { createTrafficBatch } from "../lib/events";
import { defaultExperiment } from "../lib/experiments";

export const seededExperiment: Experiment = defaultExperiment;

export const seededSeoConfig: SeoConfig = {
  title: "FunnelLab Growth Dashboard | Signup Analytics, A/B Tests, SEO/AEO",
  metaDescription:
    "Diagnose signup drop-offs, test landing page copy, and prepare answer-ready SEO content with a local deterministic growth dashboard.",
  canonicalUrl: "https://funnellab.local/growth-dashboard",
  audience: "growth, lifecycle, marketplace, fintech, and content platform teams",
  faqs: [
    {
      question: "How does FunnelLab assign A/B variants?",
      answer:
        "FunnelLab hashes the experiment id and visitor id into a stable 0-99 bucket, then maps that bucket to the active traffic allocation."
    },
    {
      question: "Which signup events are tracked?",
      answer:
        "The local event store records page views, CTA clicks, signup starts, signup completions, onboarding steps, and onboarding completions."
    },
    {
      question: "Can SEO and AEO copy be tested without paid services?",
      answer:
        "Yes. The SEO/AEO manager uses editable metadata, FAQ blocks, structured data previews, and deterministic copy suggestions with no API keys."
    }
  ]
};

export const seededEvents = createTrafficBatch(0, seededExperiment, 420);
