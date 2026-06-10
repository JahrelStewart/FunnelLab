import type { Experiment, FunnelMetrics, GrowthEvent, SeoConfig } from "../types";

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
  return requestJson<{ event: GrowthEvent; metrics: FunnelMetrics }>("/api/events", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function trackEventsBatch(payloads: TrackEventPayload[]) {
  return requestJson<{ events: GrowthEvent[]; created: number; metrics: FunnelMetrics }>("/api/events/batch", {
    method: "POST",
    body: JSON.stringify({ events: payloads })
  });
}

export async function simulateBackendTraffic(visitorCount = 96) {
  return requestJson<{ created: number; events: GrowthEvent[]; metrics: FunnelMetrics }>("/api/traffic/simulate", {
    method: "POST",
    body: JSON.stringify({ visitorCount })
  });
}

export async function resetBackendSeed(): Promise<BackendState> {
  return requestJson<BackendState>("/api/seed", {
    method: "POST",
    body: JSON.stringify({ reset: true })
  });
}

export async function saveExperiment(experiment: Experiment) {
  return requestJson<{ experiment: Experiment; metrics: FunnelMetrics }>("/api/experiment", {
    method: "PUT",
    body: JSON.stringify(experiment)
  });
}

export async function saveSeoConfig(seoConfig: SeoConfig) {
  return requestJson<{ seoConfig: SeoConfig }>("/api/seo", {
    method: "PUT",
    body: JSON.stringify(seoConfig)
  });
}

export async function getExperimentAssignment(visitorId: string): Promise<AssignmentResult> {
  const query = new URLSearchParams({ visitorId });
  return requestJson<AssignmentResult>(`/api/experiment/assignment?${query.toString()}`);
}
