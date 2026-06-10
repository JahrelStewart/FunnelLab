import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { ApiError, badRequest } from "./errors";
import { JsonStore } from "./store";
import {
  assignVisitor,
  collectEvent,
  collectEventsBatch,
  getMetrics,
  resetSeed,
  simulateTraffic,
  updateExperiment,
  updateSeoConfig
} from "./services";
import { validateBatchPayload, validateEventPayload, validateExperiment, validateSeoConfig, validateVisitorId } from "./validation";

const maxBodyBytes = 1_000_000;

function setBaseHeaders(response: ServerResponse): void {
  response.setHeader("Access-Control-Allow-Origin", process.env.FUNNELLAB_CORS_ORIGIN ?? "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  response.setHeader("Cache-Control", "no-store");
}

function sendJson(response: ServerResponse, statusCode: number, payload: unknown): void {
  setBaseHeaders(response);
  response.statusCode = statusCode;
  response.setHeader("Content-Type", "application/json; charset=utf-8");
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > maxBodyBytes) {
      throw new ApiError(413, "request body is too large");
    }
  }
  if (raw.trim().length === 0) return {};

  try {
    return JSON.parse(raw);
  } catch {
    throw badRequest("request body must be valid JSON");
  }
}

function readVisitorCount(body: unknown): number {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return 96;
  const value = (body as Record<string, unknown>).visitorCount;
  if (value === undefined) return 96;
  const visitorCount = Number(value);
  if (!Number.isInteger(visitorCount) || visitorCount < 1 || visitorCount > 500) {
    throw badRequest("visitorCount must be an integer between 1 and 500");
  }
  return visitorCount;
}

export function createApiServer(store = new JsonStore()) {
  return createServer(async (request, response) => {
    setBaseHeaders(response);

    if (request.method === "OPTIONS") {
      response.statusCode = 204;
      response.end();
      return;
    }

    try {
      const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
      const route = `${request.method ?? "GET"} ${url.pathname}`;

      if (route === "GET /api/health") {
        const state = await store.read();
        sendJson(response, 200, { ok: true, events: state.events.length, dataPath: store.filePath });
        return;
      }

      if (route === "GET /api/events") {
        const state = await store.read();
        const limit = Number(url.searchParams.get("limit") ?? state.events.length);
        const events = Number.isFinite(limit) && limit > 0 ? state.events.slice(-limit) : state.events;
        sendJson(response, 200, { events, count: state.events.length });
        return;
      }

      if (route === "POST /api/events") {
        const payload = validateEventPayload(await readJsonBody(request));
        sendJson(response, 201, await collectEvent(store, payload));
        return;
      }

      if (route === "POST /api/events/batch") {
        const payload = validateBatchPayload(await readJsonBody(request));
        sendJson(response, 201, await collectEventsBatch(store, payload));
        return;
      }

      if (route === "GET /api/metrics") {
        sendJson(response, 200, { metrics: await getMetrics(store) });
        return;
      }

      if (route === "GET /api/experiment") {
        const state = await store.read();
        sendJson(response, 200, { experiment: state.experiment });
        return;
      }

      if (route === "PUT /api/experiment") {
        const experiment = validateExperiment(await readJsonBody(request));
        sendJson(response, 200, await updateExperiment(store, experiment));
        return;
      }

      if (route === "GET /api/experiment/assignment") {
        sendJson(response, 200, await assignVisitor(store, validateVisitorId(url.searchParams.get("visitorId"))));
        return;
      }

      if (route === "POST /api/experiment/assignment") {
        const body = await readJsonBody(request);
        const visitorId =
          typeof body === "object" && body !== null && !Array.isArray(body)
            ? validateVisitorId((body as Record<string, unknown>).visitorId)
            : validateVisitorId(undefined);
        sendJson(response, 200, await assignVisitor(store, visitorId));
        return;
      }

      if (route === "GET /api/seo") {
        const state = await store.read();
        sendJson(response, 200, { seoConfig: state.seoConfig });
        return;
      }

      if (route === "PUT /api/seo") {
        const seoConfig = validateSeoConfig(await readJsonBody(request));
        sendJson(response, 200, await updateSeoConfig(store, seoConfig));
        return;
      }

      if (route === "POST /api/traffic/simulate") {
        const visitorCount = readVisitorCount(await readJsonBody(request));
        sendJson(response, 201, await simulateTraffic(store, visitorCount));
        return;
      }

      if (route === "POST /api/seed") {
        sendJson(response, 200, await resetSeed(store));
        return;
      }

      sendJson(response, 404, { error: "not_found", message: "No API route matches this request" });
    } catch (error) {
      const statusCode = error instanceof ApiError ? error.statusCode : 500;
      const message = error instanceof Error ? error.message : "Unexpected server error";
      sendJson(response, statusCode, {
        error: statusCode >= 500 ? "server_error" : "bad_request",
        message,
        details: error instanceof ApiError ? error.details : undefined
      });
    }
  });
}
