import type { Experiment, FunnelMetrics, GrowthEvent, SeoConfig } from "../types";
import {
  getStaticExperimentAssignment,
  loadStaticBackendState,
  resetStaticSeed,
  saveStaticExperiment,
  saveStaticSeoConfig,
  simulateStaticTraffic,
  trackStaticEvent,
  trackStaticEventsBatch
} from "./staticBackend";

export interface TrackEventPayload {
  name: GrowthEvent["name"];
  visitorId: string;
  sessionId: string;
  experimentId?: string;
  variantId?: GrowthEvent["variantId"];
  timestamp?: string;
  metadata?: GrowthEvent["metadata"];
}

export interface AssignmentResult {
  bucket: number;
  variantId: NonNullable<GrowthEvent["variantId"]>;
  rule: string;
}

export interface BackendState {
  events: GrowthEvent[];
  metrics: FunnelMetrics;
  experiment: Experiment;
  seoConfig: SeoConfig;
}

const apiBaseUrl = (import.meta.env.VITE_FUNNELLAB_API_BASE_URL ?? "").replace(/\/$/, "");
const staticMode = import.meta.env.VITE_FUNNELLAB_STATIC_MODE === "true";

function apiUrl(path: string): string {
  return apiBaseUrl ? `${apiBaseUrl}${path.startsWith("/") ? path : `/${path}`}` : path;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const payload = (await response.json()) as T & { message?: string };
  if (!response.ok) {
    throw new Error(payload.message ?? `FunnelLab API request failed: ${response.status}`);
  }
  return payload;
}

export async function loadBackendState(): Promise<BackendState> {
  if (staticMode) return loadStaticBackendState();

  const [eventsResponse, metricsResponse, experimentResponse, seoResponse] = await Promise.all([
    requestJson<{ events: GrowthEvent[] }>("/api/events"),
    requestJson<{ metrics: FunnelMetrics }>("/api/metrics"),
    requestJson<{ experiment: Experiment }>("/api/experiment"),
    requestJson<{ seoConfig: SeoConfig }>("/api/seo")
  ]);

  return {
    events: eventsResponse.events,
    metrics: metricsResponse.metrics,
    experiment: experimentResponse.experiment,
    seoConfig: seoResponse.seoConfig
  };
}

export async function trackEvent(payload: TrackEventPayload) {
  if (staticMode) return trackStaticEvent(payload);

  return requestJson<{ event: GrowthEvent; metrics: FunnelMetrics }>("/api/events", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function trackEventsBatch(payloads: TrackEventPayload[]) {
  if (staticMode) return trackStaticEventsBatch(payloads);

  return requestJson<{ events: GrowthEvent[]; created: number; metrics: FunnelMetrics }>("/api/events/batch", {
    method: "POST",
    body: JSON.stringify({ events: payloads })
  });
}

export async function simulateBackendTraffic(visitorCount = 96) {
  if (staticMode) return simulateStaticTraffic(visitorCount);

  return requestJson<{ created: number; events: GrowthEvent[]; metrics: FunnelMetrics }>("/api/traffic/simulate", {
    method: "POST",
    body: JSON.stringify({ visitorCount })
  });
}

export async function resetBackendSeed(): Promise<BackendState> {
  if (staticMode) return resetStaticSeed();

  return requestJson<BackendState>("/api/seed", {
    method: "POST",
    body: JSON.stringify({ reset: true })
  });
}

export async function saveExperiment(experiment: Experiment) {
  if (staticMode) return saveStaticExperiment(experiment);

  return requestJson<{ experiment: Experiment; metrics: FunnelMetrics }>("/api/experiment", {
    method: "PUT",
    body: JSON.stringify(experiment)
  });
}

export async function saveSeoConfig(seoConfig: SeoConfig) {
  if (staticMode) return saveStaticSeoConfig(seoConfig);

  return requestJson<{ seoConfig: SeoConfig }>("/api/seo", {
    method: "PUT",
    body: JSON.stringify(seoConfig)
  });
}

export async function getExperimentAssignment(visitorId: string): Promise<AssignmentResult> {
  if (staticMode) return getStaticExperimentAssignment(visitorId);

  const query = new URLSearchParams({ visitorId });
  return requestJson<AssignmentResult>(`/api/experiment/assignment?${query.toString()}`);
}
