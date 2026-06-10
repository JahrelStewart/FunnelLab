import type { EventName, Experiment, GrowthEvent, VariantId } from "../types";
import { assignVariant } from "./experiments";
import { deterministicId, seededRandom } from "./random";

interface TrackInput {
  name: EventName;
  visitorId: string;
  sessionId: string;
  experimentId?: string;
  variantId?: VariantId;
  metadata?: GrowthEvent["metadata"];
}

export function createEvent(input: TrackInput, timestamp = new Date().toISOString()): GrowthEvent {
  return {
    id: deterministicId("evt", [
      input.name,
      input.visitorId,
      input.sessionId,
      timestamp,
      input.variantId ?? "na",
      JSON.stringify(input.metadata ?? {})
    ]),
    timestamp,
    ...input
  };
}

function pushEvent(
  events: GrowthEvent[],
  name: EventName,
  visitorId: string,
  sessionId: string,
  experiment: Experiment,
  timestamp: Date,
  metadata?: GrowthEvent["metadata"]
): GrowthEvent[] {
  const variantId = assignVariant(visitorId, experiment);
  return [
    ...events,
    createEvent(
      {
        name,
        visitorId,
        sessionId,
        experimentId: experiment.id,
        variantId,
        metadata
      },
      timestamp.toISOString()
    )
  ];
}

export function createTrafficBatch(
  existingEventCount: number,
  experiment: Experiment,
  visitorCount = 72
): GrowthEvent[] {
  const random = seededRandom(`traffic:${existingEventCount}:${visitorCount}:${experiment.updatedAt}`);
  const baseTime = new Date("2026-06-04T14:00:00.000Z").getTime() + existingEventCount * 45_000;
  let events: GrowthEvent[] = [];

  for (let index = 0; index < visitorCount; index += 1) {
    const visitorId = `sim-${existingEventCount}-${index.toString().padStart(3, "0")}`;
    const sessionId = `session-${existingEventCount}-${index.toString().padStart(3, "0")}`;
    const timestamp = new Date(baseTime + index * 82_000);
    const variantId = assignVariant(visitorId, experiment);
    const lift = variantId === "B" ? 0.06 : 0;

    events = pushEvent(events, "page_viewed", visitorId, sessionId, experiment, timestamp, {
      source: random() > 0.48 ? "organic" : "paid"
    });

    if (random() < 0.58 + lift) {
      events = pushEvent(events, "cta_clicked", visitorId, sessionId, experiment, new Date(timestamp.getTime() + 9_000));
    }
    if (random() < 0.43 + lift) {
      events = pushEvent(events, "signup_started", visitorId, sessionId, experiment, new Date(timestamp.getTime() + 31_000));
    }
    if (random() < 0.31 + lift) {
      events = pushEvent(events, "signup_completed", visitorId, sessionId, experiment, new Date(timestamp.getTime() + 88_000));
    }
    if (random() < 0.24 + lift) {
      events = pushEvent(
        events,
        "onboarding_step_completed",
        visitorId,
        sessionId,
        experiment,
        new Date(timestamp.getTime() + 140_000),
        { step: "workspace" }
      );
      events = pushEvent(
        events,
        "onboarding_step_completed",
        visitorId,
        sessionId,
        experiment,
        new Date(timestamp.getTime() + 170_000),
        { step: "goals" }
      );
    }
    if (random() < 0.19 + lift) {
      events = pushEvent(
        events,
        "onboarding_step_completed",
        visitorId,
        sessionId,
        experiment,
        new Date(timestamp.getTime() + 210_000),
        { step: "activation" }
      );
      events = pushEvent(
        events,
        "onboarding_completed",
        visitorId,
        sessionId,
        experiment,
        new Date(timestamp.getTime() + 245_000)
      );
    }
  }

  return events;
}
