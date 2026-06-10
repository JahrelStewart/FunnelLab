import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { seededExperiment, seededSeoConfig } from "../data/seed";
import { calculateFunnelMetrics } from "../lib/metrics";
import type { GrowthEvent } from "../types";

const postedEvents: GrowthEvent[] = [];
let events: GrowthEvent[] = [];
let seoConfig = seededSeoConfig;

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" }
    })
  );
}

function makeEvent(payload: Partial<GrowthEvent> & Pick<GrowthEvent, "name" | "visitorId" | "sessionId">): GrowthEvent {
  return {
    id: `evt-test-${postedEvents.length}`,
    timestamp: new Date(Date.UTC(2026, 5, 4, 12, postedEvents.length)).toISOString(),
    experimentId: seededExperiment.id,
    variantId: payload.variantId ?? "A",
    metadata: payload.metadata,
    ...payload
  };
}

beforeEach(() => {
  postedEvents.splice(0);
  events = [];
  seoConfig = seededSeoConfig;

  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = input.toString();
      const method = init?.method ?? "GET";

      if (path.endsWith("/api/events") && method === "GET") {
        return jsonResponse({ events, count: events.length });
      }

      if (path.endsWith("/api/metrics")) {
        return jsonResponse({ metrics: calculateFunnelMetrics(events) });
      }

      if (path.endsWith("/api/experiment")) {
        return jsonResponse({ experiment: seededExperiment });
      }

      if (path.endsWith("/api/seo")) {
        if (method === "PUT") {
          seoConfig = JSON.parse(init?.body?.toString() ?? "{}");
          return jsonResponse({ seoConfig });
        }

        return jsonResponse({ seoConfig });
      }

      if (path.endsWith("/api/events") && method === "POST") {
        const payload = JSON.parse(init?.body?.toString() ?? "{}");
        const event = makeEvent(payload);
        postedEvents.push(event);
        events.push(event);
        return jsonResponse({ event, metrics: calculateFunnelMetrics(events) }, 201);
      }

      throw new Error(`Unexpected request in test: ${method} ${path}`);
    })
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("landing to signup flow", () => {
  it("carries the landing visitor and session into signup tracking", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Landing Preview" }));
    await screen.findByRole("heading", { name: "Landing Preview" });

    fireEvent.click(screen.getByRole("button", { name: "Record view" }));
    fireEvent.click(screen.getByRole("button", { name: "Click CTA" }));

    await screen.findByRole("heading", { name: "Signup Flow" });
    expect((screen.getByDisplayValue("preview-visitor-014") as HTMLInputElement).value).toBe("preview-visitor-014");

    fireEvent.click(screen.getByRole("button", { name: "Start signup" }));

    await waitFor(() => expect(postedEvents).toHaveLength(4));
    expect(postedEvents.map((event) => event.name)).toEqual([
      "page_viewed",
      "cta_clicked",
      "page_viewed",
      "signup_started"
    ]);
    expect(new Set(postedEvents.map((event) => event.visitorId))).toEqual(new Set(["preview-visitor-014"]));
    expect(new Set(postedEvents.map((event) => event.sessionId))).toEqual(new Set(["preview-visitor-014-landing"]));
    expect(new Set(postedEvents.map((event) => event.variantId))).toEqual(new Set(["A"]));
  });
});

describe("SEO/AEO editor", () => {
  it("keeps edits as a draft until the user saves once", async () => {
    const fetchMock = globalThis.fetch as ReturnType<typeof vi.fn>;
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "SEO/AEO" }));
    await screen.findByRole("heading", { name: "SEO/AEO" });

    fireEvent.change(screen.getByDisplayValue(seededSeoConfig.title), {
      target: { value: "FunnelLab Real Funnel QA | Signup Analytics" }
    });

    const seoWritesBeforeSave = fetchMock.mock.calls.filter(
      ([input, init]) => input.toString().endsWith("/api/seo") && init?.method === "PUT"
    );
    expect(seoWritesBeforeSave).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Save SEO/AEO" }));

    await waitFor(() => {
      const seoWrites = fetchMock.mock.calls.filter(
        ([input, init]) => input.toString().endsWith("/api/seo") && init?.method === "PUT"
      );
      expect(seoWrites).toHaveLength(1);
    });
    expect(seoConfig.title).toBe("FunnelLab Real Funnel QA | Signup Analytics");
  });
});
