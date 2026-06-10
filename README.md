# FunnelLab - Signup, A/B Testing, SEO/AEO Growth Dashboard

FunnelLab is a local, deterministic React + TypeScript growth workspace for signup analytics, landing page A/B copy, signup and onboarding tracking, SEO/AEO content editing, and analyst-style recommendations. It now runs against a real local Node API with durable JSON persistence. No paid services or API keys are required.

## Run It

```bash
npm install
npm run seed
npm run dev
npm test
npm run build
```

`npm run dev` starts both services:

- Frontend: Vite at `http://127.0.0.1:5174`
- Backend: native Node HTTP API at `http://127.0.0.1:8787`

## Environment

No API keys or paid services are required. FunnelLab reads backend/runtime settings from `.env`; copy `.env.example` if you need a fresh template.

```env
FUNNELLAB_API_HOST=127.0.0.1
FUNNELLAB_API_PORT=8787
FUNNELLAB_WEB_HOST=127.0.0.1
FUNNELLAB_WEB_PORT=5174
FUNNELLAB_CORS_ORIGIN=*
```

Optional production-style settings:

- `FUNNELLAB_DATA_PATH` points the durable JSON store at a persistent volume or alternate local file.
- `VITE_FUNNELLAB_API_BASE_URL` points a separately hosted frontend at the API, for example `https://api.example.com`.
- `VITE_FUNNELLAB_STATIC_MODE=true` runs the same dashboard workflows against browser `localStorage`, which is useful for GitHub Pages because Pages cannot run the Node API.
- `VITE_BASE_PATH=./` keeps built assets relative so the app can run from a repository subpath such as `https://username.github.io/FunnelLab/`.
- `PORT` and `HOST` are still supported as platform fallbacks for the API when `FUNNELLAB_API_PORT` or `FUNNELLAB_API_HOST` are not set.

## GitHub Pages

The repository includes a Pages workflow at `.github/workflows/deploy-pages.yml`. It builds the static app with:

```env
VITE_FUNNELLAB_STATIC_MODE=true
VITE_BASE_PATH=./
```

In that mode the UI, event tracking, traffic simulation, A/B assignment, experiment editor, SEO/AEO editor, analyst view, and reset flow behave the same, but persistence is browser-local instead of the Node JSON file. Local full-stack development still uses the Node API by default.

Separate scripts are available when useful:

```bash
npm run dev:web
npm run dev:api
npm run seed
```

## Local Data

The backend stores events, experiment config, and SEO/AEO config in:

```text
server/data/funnellab-store.json
```

Override the path with `FUNNELLAB_DATA_PATH`:

```bash
FUNNELLAB_DATA_PATH=/tmp/funnellab-store.json npm run dev:api
```

`npm run seed` resets the durable store with realistic deterministic events, the default experiment, and default SEO/AEO content.

## Demo Walkthrough

1. Open the Dashboard and scan page views, signup starts, signup completions, onboarding completions, conversion rate, drop-off rate, the active experiment, and the recent event stream.
2. Use Simulate traffic to call the backend traffic generator and persist a deterministic batch of realistic events.
3. Open Landing Preview, switch between variants A and B, record a page view, then click a CTA to post `cta_clicked` and carry the same visitor/session into the signup flow.
4. Open Signup Flow and complete the account, team, workspace, goals, and activation steps. The app posts `page_viewed`, `signup_started`, `signup_completed`, `onboarding_step_completed`, and `onboarding_completed` for the active signup visitor.
5. Open Experiments to inspect deterministic server-backed assignment, compare conversion by variant, and persist headline, subheadline, and CTA copy.
6. Open SEO/AEO to edit persisted title, meta description, canonical URL, FAQ answer blocks, search preview, structured data JSON-LD, and deterministic copy suggestions.
7. Open Analyst to see the largest drop-off, winner signal, next experiment suggestions, and copy recommendations.

## API Endpoints

Collector and analytics:

- `POST /api/events`
- `POST /api/events/batch`
- `GET /api/events`
- `GET /api/metrics`
- `POST /api/traffic/simulate`

Experiment and assignment:

- `GET /api/experiment`
- `PUT /api/experiment`
- `GET /api/experiment/assignment?visitorId=visitor-123`
- `POST /api/experiment/assignment`

SEO/AEO and seed:

- `GET /api/seo`
- `PUT /api/seo`
- `POST /api/seed`
- `GET /api/health`

## Collector Usage

Single event:

```bash
curl -X POST http://127.0.0.1:8787/api/events \
  -H "Content-Type: application/json" \
  -d '{
    "name": "page_viewed",
    "visitorId": "visitor-docs-001",
    "sessionId": "session-docs-001",
    "metadata": { "source": "organic" }
  }'
```

Browser snippet:

```html
<script>
  async function trackFunnelLab(name, metadata = {}) {
    await fetch("http://127.0.0.1:8787/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        visitorId: "visitor-docs-001",
        sessionId: "session-docs-001",
        metadata
      })
    });
  }

  trackFunnelLab("cta_clicked", { cta: "Fix the funnel" });
</script>
```

Batch event:

```bash
curl -X POST http://127.0.0.1:8787/api/events/batch \
  -H "Content-Type: application/json" \
  -d '{
    "events": [
      { "name": "page_viewed", "visitorId": "visitor-batch-001", "sessionId": "session-batch-001" },
      { "name": "signup_started", "visitorId": "visitor-batch-001", "sessionId": "session-batch-001" }
    ]
  }'
```

## Tracking Logic

- A/B assignment is stable: `hash(experimentId + visitorId) % 100` maps each visitor into a 0-99 bucket.
- The default split is 50/50, with variant A owning buckets under 50 and variant B owning the rest.
- Events are validated and stored in durable local JSON by the backend.
- If an incoming event omits `variantId`, the backend assigns one from the persisted experiment config.
- Seeded events populate the dashboard on first run through deterministic traffic generation.
- Funnel totals count event names: page views, CTA clicks, signup starts, signup completions, onboarding step completions, and onboarding completions.
- Conversion rate is `signup_completed / page_viewed`.
- Signup completion rate is `signup_completed / signup_started`.
- Drop-off rate is `1 - onboarding_completed / page_viewed`.
- Variant conversion uses unique visitors per variant so repeated completion events do not inflate A/B performance.
- Analyst and SEO recommendations are deterministic local rules based on the current metrics and edited copy.

## Verification

```bash
npm run seed
npm test
npm run build
curl http://127.0.0.1:8787/api/health
curl http://127.0.0.1:8787/api/metrics
```

## Employer Mapping

### Scribd

- Subscription/signup funnel instrumentation across landing, registration, onboarding, and activation.
- SEO/AEO metadata, FAQ structured data, and answer-ready copy for content discovery.
- Experiment copy editor that mirrors growth testing around value propositions and reader trust.

### Instacart

- Marketplace-style funnel thinking: traffic source, CTA intent, signup start, completion, and activation.
- Local event simulation supports interview discussion around growth loops without production analytics access.
- Analyst recommendations prioritize drop-offs before increasing acquisition spend.

### Affirm

- Deterministic A/B assignment and auditable experiment logic suited to regulated or trust-heavy flows.
- SEO/AEO manager emphasizes transparent copy, canonical URLs, and structured answers.
- Variant conversion uses unique visitors to avoid misleading performance reads.

## Resume Bullets

- Built FunnelLab, a React + TypeScript growth dashboard backed by a local Node event collector, durable JSON analytics store, deterministic A/B assignment, and Vitest coverage for metrics, assignment, ingestion, and persistence.
- Implemented a polished full-stack local demo spanning signup/onboarding instrumentation, experiment copy editing, SEO/AEO structured data previews, and deterministic analyst recommendations without paid services.
- Designed backend traffic generation that writes persisted funnel events for conversion, variant performance, drop-off detection, and copy recommendation walkthroughs.

## Project Shape

```text
server/
  app.ts               Native HTTP API routes
  services.ts          Event ingestion, metrics, assignment, SEO, seed, traffic actions
  store.ts             Durable JSON store with queued writes
  validation.ts        Collector/config validation
  scripts/             Dev runner and seed command
  test/                API coverage for ingestion, metrics, assignment, persistence
src/
  App.tsx              Main application shell and pages
  data/seed.ts         Seed experiment, SEO config, and deterministic events
  lib/events.ts        Event creation and traffic generation
  lib/experiments.ts   A/B assignment and variant performance
  lib/metrics.ts       Funnel aggregation and conversion calculations
  lib/seo.ts           JSON-LD and deterministic recommendations
  lib/tracking.ts      Browser tracking/API client
  test/                Vitest coverage for metrics and assignment
```
