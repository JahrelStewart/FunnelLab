import { beforeEach, describe, expect, it } from "vitest";
import { seededExperiment, seededSeoConfig } from "../data/seed";
import {
  getStaticExperimentAssignment,
  loadStaticBackendState,
  resetStaticSeed,
  saveStaticExperiment,
  saveStaticSeoConfig,
  simulateStaticTraffic,
  trackStaticEvent
} from "../lib/staticBackend";

beforeEach(() => {
  window.localStorage.clear();
});

describe("static GitHub Pages backend", () => {
  it("hydrates the same seeded dashboard state without the Node API", () => {
    const state = loadStaticBackendState();

    expect(state.events).toHaveLength(1437);
    expect(state.metrics.totals.pageViews).toBe(420);
    expect(state.experiment.name).toBe(seededExperiment.name);
    expect(state.seoConfig.title).toBe(seededSeoConfig.title);
  });

  it("tracks events and persists metrics in browser storage", () => {
    const tracked = trackStaticEvent({
      name: "page_viewed",
      visitorId: "static-visitor-001",
      sessionId: "static-session-001"
    });

    expect(tracked.event.variantId).toBe(getStaticExperimentAssignment("static-visitor-001").variantId);
    expect(tracked.metrics.totals.pageViews).toBe(421);
    expect(loadStaticBackendState().events).toHaveLength(1438);
  });

  it("simulates traffic and can reset back to seed state", () => {
    const simulated = simulateStaticTraffic(5);

    expect(simulated.created).toBeGreaterThanOrEqual(5);
    expect(simulated.metrics.totals.pageViews).toBe(425);

    const reset = resetStaticSeed();
    expect(reset.events).toHaveLength(1437);
    expect(reset.metrics.totals.pageViews).toBe(420);
  });

  it("persists experiment and SEO edits locally", () => {
    const experiment = {
      ...seededExperiment,
      variants: seededExperiment.variants.map((variant) =>
        variant.id === "B" ? { ...variant, headline: "Find the signup friction GitHub Pages can show" } : variant
      )
    };

    const savedExperiment = saveStaticExperiment(experiment);
    expect(savedExperiment.experiment.variants.find((variant) => variant.id === "B")?.headline).toBe(
      "Find the signup friction GitHub Pages can show"
    );

    const savedSeo = saveStaticSeoConfig({
      ...seededSeoConfig,
      title: "FunnelLab Static Growth Dashboard"
    });

    expect(savedSeo.seoConfig.title).toBe("FunnelLab Static Growth Dashboard");
    expect(loadStaticBackendState().seoConfig.title).toBe("FunnelLab Static Growth Dashboard");
  });
});
