// @vitest-environment node
import { mkdtemp } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { defaultExperiment, assignVariant } from "../../src/lib/experiments";
import { createApiServer } from "../app";
import { createSeedState, JsonStore } from "../store";

interface TestContext {
  baseUrl: string;
  dataPath: string;
  server: Server;
}

const openServers: Server[] = [];

async function startServerWithEmptyStore(): Promise<TestContext> {
  const directory = await mkdtemp(join(tmpdir(), "funnellab-api-"));
  const dataPath = join(directory, "store.json");
  const store = new JsonStore(dataPath);
  await store.write({ ...createSeedState(), events: [] });

  const server = createApiServer(store);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  openServers.push(server);
  const address = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    dataPath,
    server
  };
}

async function apiRequest(context: TestContext, path: string, init?: RequestInit) {
  const response = await fetch(`${context.baseUrl}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  return {
    response,
    body: (await response.json()) as Record<string, any>
  };
}

afterEach(async () => {
  await Promise.all(
    openServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        })
    )
  );
});

describe("FunnelLab API", () => {
  it("ingests validated events and persists them to durable JSON", async () => {
    const context = await startServerWithEmptyStore();
    const { response, body } = await apiRequest(context, "/api/events", {
      method: "POST",
      body: JSON.stringify({
        name: "page_viewed",
        visitorId: "visitor-one",
        sessionId: "session-one",
        metadata: { source: "organic" }
      })
    });

    expect(response.status).toBe(201);
    expect(body.event.name).toBe("page_viewed");
    expect(body.event.variantId).toBe(assignVariant("visitor-one", defaultExperiment));
    expect(body.metrics.totals.pageViews).toBe(1);

    const stored = await new JsonStore(context.dataPath).read();
    expect(stored.events).toHaveLength(1);
    expect(stored.events[0].id).toBe(body.event.id);
  });

  it("aggregates metrics from batch-ingested events", async () => {
    const context = await startServerWithEmptyStore();
    const { response, body } = await apiRequest(context, "/api/events/batch", {
      method: "POST",
      body: JSON.stringify({
        events: [
          { name: "page_viewed", visitorId: "batch-a", sessionId: "batch-session-a", variantId: "A" },
          { name: "cta_clicked", visitorId: "batch-a", sessionId: "batch-session-a", variantId: "A" },
          { name: "signup_started", visitorId: "batch-a", sessionId: "batch-session-a", variantId: "A" },
          { name: "signup_completed", visitorId: "batch-a", sessionId: "batch-session-a", variantId: "A" },
          { name: "page_viewed", visitorId: "batch-b", sessionId: "batch-session-b", variantId: "B" }
        ]
      })
    });

    expect(response.status).toBe(201);
    expect(body.created).toBe(5);
    expect(body.metrics.totals.pageViews).toBe(2);
    expect(body.metrics.totals.signupCompletions).toBe(1);
    expect(body.metrics.variantPerformance.find((variant: any) => variant.variantId === "A").signupConversionRate).toBe(1);
  });

  it("exposes deterministic A/B assignment and honors persisted experiment config", async () => {
    const context = await startServerWithEmptyStore();
    const first = await apiRequest(context, "/api/experiment/assignment?visitorId=stable-visitor");
    const second = await apiRequest(context, "/api/experiment/assignment?visitorId=stable-visitor");

    expect(first.body).toEqual(second.body);
    expect(first.body.rule).toContain("stable-visitor");

    const forcedAExperiment = {
      ...defaultExperiment,
      variants: defaultExperiment.variants.map((variant) =>
        variant.id === "A" ? { ...variant, allocation: 100 } : { ...variant, allocation: 0 }
      )
    };

    const update = await apiRequest(context, "/api/experiment", {
      method: "PUT",
      body: JSON.stringify(forcedAExperiment)
    });
    expect(update.response.status).toBe(200);

    const forced = await apiRequest(context, "/api/experiment/assignment?visitorId=would-usually-vary");
    expect(forced.body.variantId).toBe("A");

    const stored = await new JsonStore(context.dataPath).read();
    expect(stored.experiment.variants[0].allocation).toBe(100);
  });

  it("generates simulated traffic through the backend and persists real events", async () => {
    const context = await startServerWithEmptyStore();
    const { response, body } = await apiRequest(context, "/api/traffic/simulate", {
      method: "POST",
      body: JSON.stringify({ visitorCount: 5 })
    });

    expect(response.status).toBe(201);
    expect(body.created).toBeGreaterThanOrEqual(5);
    expect(body.metrics.totals.pageViews).toBe(5);
    expect(body.events).toHaveLength(body.created);

    const stored = await new JsonStore(context.dataPath).read();
    expect(stored.events).toHaveLength(body.created);
  });

  it("persists SEO/AEO configuration updates", async () => {
    const context = await startServerWithEmptyStore();
    const seed = createSeedState();
    const nextSeoConfig = {
      ...seed.seoConfig,
      title: "FunnelLab Signup Analytics With Real Local Collection"
    };

    const { response, body } = await apiRequest(context, "/api/seo", {
      method: "PUT",
      body: JSON.stringify(nextSeoConfig)
    });

    expect(response.status).toBe(200);
    expect(body.seoConfig.title).toBe(nextSeoConfig.title);

    const stored = await new JsonStore(context.dataPath).read();
    expect(stored.seoConfig.title).toBe(nextSeoConfig.title);
  });
});
