import { seededEvents, seededExperiment, seededSeoConfig } from "../data/seed";
import type { Experiment, FunnelMetrics, GrowthEvent, SeoConfig } from "../types";
import { createEvent, createTrafficBatch } from "./events";
import { assignVariant, explainAssignment } from "./experiments";
import { calculateFunnelMetrics } from "./metrics";

export interface StaticTrackEventPayload {
  name: GrowthEvent["name"];
  visitorId: string;
  sessionId: string;
  experimentId?: string;
  variantId?: GrowthEvent["variantId"];
  timestamp?: string;
  metadata?: GrowthEvent["metadata"];
}

interface StaticStoreState {
  version: 1;
  updatedAt: string;
  events: GrowthEvent[];
  experiment: Experiment;
  seoConfig: SeoConfig;
}

export interface StaticBackendState {
  events: GrowthEvent[];
  metrics: FunnelMetrics;
  experiment: Experiment;
  seoConfig: SeoConfig;
}

const storageKey = "funnellab:static-store:v1";
let memoryState: StaticStoreState | undefined;

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function looksLikeObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function createSeedState(): StaticStoreState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    events: cloneJson(seededEvents),
    experiment: cloneJson(seededExperiment),
    seoConfig: cloneJson(seededSeoConfig)
  };
}

function migrateState(input: unknown): StaticStoreState {
  const seed = createSeedState();
  if (!looksLikeObject(input)) return seed;

  return {
    version: 1,
    updatedAt: typeof input.updatedAt === "string" ? input.updatedAt : new Date().toISOString(),
    events: Array.isArray(input.events) ? (input.events as GrowthEvent[]) : seed.events,
    experiment: looksLikeObject(input.experiment) ? (input.experiment as unknown as Experiment) : seed.experiment,
    seoConfig: looksLikeObject(input.seoConfig) ? (input.seoConfig as unknown as SeoConfig) : seed.seoConfig
  };
}

function readState(): StaticStoreState {
  const localStorage = storage();
  if (!localStorage) {
    memoryState ??= createSeedState();
    return cloneJson(memoryState);
  }

  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) {
      const seed = createSeedState();
      writeState(seed);
      return seed;
    }
    return migrateState(JSON.parse(raw));
  } catch {
    const seed = createSeedState();
    writeState(seed);
    return seed;
  }
}

function writeState(state: StaticStoreState): StaticStoreState {
  const normalized = migrateState({ ...state, updatedAt: new Date().toISOString() });
  memoryState = cloneJson(normalized);

  try {
    storage()?.setItem(storageKey, JSON.stringify(normalized));
  } catch {
    // localStorage can be unavailable or full on static hosts; memory still keeps the session usable.
  }

  return cloneJson(normalized);
}

function updateState(mutator: (state: StaticStoreState) => StaticStoreState): StaticStoreState {
  return writeState(mutator(cloneJson(readState())));
}

function toBackendState(state: StaticStoreState): StaticBackendState {
  return {
    events: state.events,
    metrics: calculateFunnelMetrics(state.events),
    experiment: state.experiment,
    seoConfig: state.seoConfig
  };
}

function materializeEvent(payload: StaticTrackEventPayload, experiment: Experiment, timestamp: string): GrowthEvent {
  const variantId = payload.variantId ?? assignVariant(payload.visitorId, experiment);
  return createEvent(
    {
      name: payload.name,
      visitorId: payload.visitorId,
      sessionId: payload.sessionId,
      experimentId: payload.experimentId ?? experiment.id,
      variantId,
      metadata: payload.metadata
    },
    timestamp
  );
}

export function loadStaticBackendState(): StaticBackendState {
  return toBackendState(readState());
}

export function trackStaticEvent(payload: StaticTrackEventPayload) {
  let createdEvent: GrowthEvent | undefined;
  const state = updateState((current) => {
    createdEvent = materializeEvent(payload, current.experiment, payload.timestamp ?? new Date().toISOString());
    return {
      ...current,
      events: [...current.events, createdEvent]
    };
  });

  return {
    event: createdEvent!,
    metrics: calculateFunnelMetrics(state.events)
  };
}

export function trackStaticEventsBatch(payloads: StaticTrackEventPayload[]) {
  const baseTime = Date.now();
  let createdEvents: GrowthEvent[] = [];
  const state = updateState((current) => {
    createdEvents = payloads.map((payload, index) =>
      materializeEvent(payload, current.experiment, payload.timestamp ?? new Date(baseTime + index).toISOString())
    );
    return {
      ...current,
      events: [...current.events, ...createdEvents]
    };
  });

  return {
    events: createdEvents,
    created: createdEvents.length,
    metrics: calculateFunnelMetrics(state.events)
  };
}

export function simulateStaticTraffic(visitorCount = 96) {
  let createdEvents: GrowthEvent[] = [];
  const state = updateState((current) => {
    createdEvents = createTrafficBatch(current.events.length, current.experiment, visitorCount);
    return {
      ...current,
      events: [...current.events, ...createdEvents]
    };
  });

  return {
    created: createdEvents.length,
    events: state.events,
    metrics: calculateFunnelMetrics(state.events)
  };
}

export function resetStaticSeed(): StaticBackendState {
  return toBackendState(writeState(createSeedState()));
}

export function saveStaticExperiment(experiment: Experiment) {
  const state = updateState((current) => ({
    ...current,
    experiment: {
      ...experiment,
      updatedAt: new Date().toISOString()
    }
  }));

  return {
    experiment: state.experiment,
    metrics: calculateFunnelMetrics(state.events)
  };
}

export function saveStaticSeoConfig(seoConfig: SeoConfig) {
  const state = updateState((current) => ({
    ...current,
    seoConfig
  }));

  return {
    seoConfig: state.seoConfig
  };
}

export function getStaticExperimentAssignment(visitorId: string) {
  return explainAssignment(visitorId, readState().experiment);
}
