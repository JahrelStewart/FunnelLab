import type { Experiment, GrowthEvent, SeoConfig } from "../src/types";
import { createEvent, createTrafficBatch } from "../src/lib/events";
import { assignVariant, explainAssignment } from "../src/lib/experiments";
import { calculateFunnelMetrics } from "../src/lib/metrics";
import type { JsonStore } from "./store";
import { validateEventPayload, type EventCollectorPayload } from "./validation";

function materializeEvent(payload: EventCollectorPayload, experiment: Experiment, timestamp: string): GrowthEvent {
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

export async function collectEvent(store: JsonStore, payload: EventCollectorPayload) {
  const validated = validateEventPayload(payload);
  let createdEvent: GrowthEvent | undefined;

  const state = await store.update((current) => {
    const event = materializeEvent(validated, current.experiment, validated.timestamp ?? new Date().toISOString());
    createdEvent = event;
    return {
      ...current,
      events: [...current.events, event]
    };
  });

  return {
    event: createdEvent!,
    metrics: calculateFunnelMetrics(state.events)
  };
}

export async function collectEventsBatch(store: JsonStore, payloads: EventCollectorPayload[]) {
  const baseTime = Date.now();
  let createdEvents: GrowthEvent[] = [];

  const state = await store.update((current) => {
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

export async function getMetrics(store: JsonStore) {
  const state = await store.read();
  return calculateFunnelMetrics(state.events);
}

export async function assignVisitor(store: JsonStore, visitorId: string) {
  const state = await store.read();
  return explainAssignment(visitorId, state.experiment);
}

export async function updateExperiment(store: JsonStore, experiment: Experiment) {
  const state = await store.update((current) => ({
    ...current,
    experiment
  }));

  return {
    experiment: state.experiment,
    metrics: calculateFunnelMetrics(state.events)
  };
}

export async function updateSeoConfig(store: JsonStore, seoConfig: SeoConfig) {
  const state = await store.update((current) => ({
    ...current,
    seoConfig
  }));

  return {
    seoConfig: state.seoConfig
  };
}

export async function simulateTraffic(store: JsonStore, visitorCount: number) {
  let createdEvents: GrowthEvent[] = [];

  const state = await store.update((current) => {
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

export async function resetSeed(store: JsonStore) {
  const state = await store.reset();
  return {
    events: state.events,
    experiment: state.experiment,
    seoConfig: state.seoConfig,
    metrics: calculateFunnelMetrics(state.events)
  };
}
