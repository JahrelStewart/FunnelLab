import type { EventName, Experiment, GrowthEvent, SeoConfig, VariantId } from "../src/types";
import { badRequest } from "./errors";

const eventNames = new Set<EventName>([
  "page_viewed",
  "cta_clicked",
  "signup_started",
  "signup_completed",
  "onboarding_step_completed",
  "onboarding_completed"
]);

const variantIds = new Set<VariantId>(["A", "B"]);

export interface EventCollectorPayload {
  name: EventName;
  visitorId: string;
  sessionId: string;
  experimentId?: string;
  variantId?: VariantId;
  timestamp?: string;
  metadata?: GrowthEvent["metadata"];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(value: unknown, field: string, maxLength = 240): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw badRequest(`${field} is required`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw badRequest(`${field} must be ${maxLength} characters or fewer`);
  }
  return normalized;
}

function optionalStringField(value: unknown, field: string, maxLength = 500): string | undefined {
  if (value === undefined) return undefined;
  return stringField(value, field, maxLength);
}

function assertIsoTimestamp(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  const timestamp = stringField(value, "timestamp", 64);
  if (Number.isNaN(Date.parse(timestamp))) {
    throw badRequest("timestamp must be an ISO date string");
  }
  return new Date(timestamp).toISOString();
}

function validateMetadata(value: unknown): GrowthEvent["metadata"] | undefined {
  if (value === undefined) return undefined;
  if (!isObject(value)) throw badRequest("metadata must be an object");

  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => {
      if (!["string", "number", "boolean"].includes(typeof entry)) {
        throw badRequest("metadata values must be strings, numbers, or booleans", { key });
      }
      if (typeof entry === "number" && !Number.isFinite(entry)) {
        throw badRequest("metadata numbers must be finite", { key });
      }
      return [key, entry as string | number | boolean];
    })
  );
}

export function validateEventPayload(input: unknown): EventCollectorPayload {
  if (!isObject(input)) throw badRequest("event payload must be an object");

  const name = input.name;
  if (typeof name !== "string" || !eventNames.has(name as EventName)) {
    throw badRequest("name must be a supported event name");
  }

  const variantId = input.variantId;
  if (variantId !== undefined && (typeof variantId !== "string" || !variantIds.has(variantId as VariantId))) {
    throw badRequest("variantId must be A or B");
  }

  return {
    name: name as EventName,
    visitorId: stringField(input.visitorId, "visitorId"),
    sessionId: stringField(input.sessionId, "sessionId"),
    experimentId: optionalStringField(input.experimentId, "experimentId"),
    variantId: variantId as VariantId | undefined,
    timestamp: assertIsoTimestamp(input.timestamp),
    metadata: validateMetadata(input.metadata)
  };
}

export function validateBatchPayload(input: unknown): EventCollectorPayload[] {
  const events = Array.isArray(input) ? input : isObject(input) ? input.events : undefined;
  if (!Array.isArray(events)) throw badRequest("batch payload must include an events array");
  if (events.length === 0) throw badRequest("batch must include at least one event");
  if (events.length > 500) throw badRequest("batch cannot include more than 500 events");
  return events.map(validateEventPayload);
}

export function validateExperiment(input: unknown): Experiment {
  if (!isObject(input)) throw badRequest("experiment payload must be an object");
  const variants = input.variants;
  if (!Array.isArray(variants) || variants.length !== 2) {
    throw badRequest("experiment must include two variants");
  }

  const normalizedVariants = variants.map((variant) => {
    if (!isObject(variant)) throw badRequest("each variant must be an object");
    const id = variant.id;
    if (typeof id !== "string" || !variantIds.has(id as VariantId)) {
      throw badRequest("variant id must be A or B");
    }
    const allocation = Number(variant.allocation);
    if (!Number.isFinite(allocation) || allocation < 0 || allocation > 100) {
      throw badRequest("variant allocation must be between 0 and 100");
    }
    return {
      id: id as VariantId,
      headline: stringField(variant.headline, "variant.headline", 180),
      subheadline: stringField(variant.subheadline, "variant.subheadline", 360),
      cta: stringField(variant.cta, "variant.cta", 80),
      allocation
    };
  });

  const allocationTotal = normalizedVariants.reduce((sum, variant) => sum + variant.allocation, 0);
  if (allocationTotal !== 100) {
    throw badRequest("variant allocations must add up to 100");
  }

  const status = input.status;
  if (!["active", "draft", "paused"].includes(String(status))) {
    throw badRequest("experiment status must be active, draft, or paused");
  }

  const primaryMetric = input.primaryMetric;
  if (typeof primaryMetric !== "string" || !eventNames.has(primaryMetric as EventName)) {
    throw badRequest("primaryMetric must be a supported event name");
  }

  return {
    id: stringField(input.id, "experiment.id"),
    name: stringField(input.name, "experiment.name", 160),
    status: status as Experiment["status"],
    hypothesis: stringField(input.hypothesis, "experiment.hypothesis", 500),
    primaryMetric: primaryMetric as EventName,
    updatedAt: new Date().toISOString(),
    variants: normalizedVariants
  };
}

export function validateSeoConfig(input: unknown): SeoConfig {
  if (!isObject(input)) throw badRequest("SEO config payload must be an object");
  const faqs = input.faqs;
  if (!Array.isArray(faqs) || faqs.length === 0 || faqs.length > 12) {
    throw badRequest("SEO config must include 1-12 FAQ entries");
  }

  return {
    title: stringField(input.title, "title", 120),
    metaDescription: stringField(input.metaDescription, "metaDescription", 320),
    canonicalUrl: stringField(input.canonicalUrl, "canonicalUrl", 300),
    audience: stringField(input.audience, "audience", 240),
    faqs: faqs.map((faq) => {
      if (!isObject(faq)) throw badRequest("each FAQ must be an object");
      return {
        question: stringField(faq.question, "faq.question", 220),
        answer: stringField(faq.answer, "faq.answer", 600)
      };
    })
  };
}

export function validateVisitorId(value: unknown): string {
  return stringField(value, "visitorId");
}
