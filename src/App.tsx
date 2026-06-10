import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  ClipboardList,
  Eye,
  FileJson,
  FlaskConical,
  Gauge,
  LayoutDashboard,
  LineChart,
  Link as LinkIcon,
  MousePointerClick,
  PanelTop,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Split,
  Target,
  TrendingUp,
  UserRoundCheck,
  Wand2
} from "lucide-react";
import type {
  AppView,
  EventName,
  Experiment,
  ExperimentVariant,
  FunnelMetrics,
  GrowthEvent,
  SeoConfig,
  SeoFaq,
  VariantId
} from "./types";
import { seededEvents, seededExperiment, seededSeoConfig } from "./data/seed";
import {
  getExperimentAssignment,
  loadBackendState,
  resetBackendSeed,
  saveExperiment as persistExperiment,
  saveSeoConfig as persistSeoConfig,
  simulateBackendTraffic,
  trackEvent as postTrackEvent
} from "./lib/tracking";
import { assignVariant, explainAssignment, getVariant } from "./lib/experiments";
import { calculateFunnelMetrics, identifyLargestDropOff, percentage } from "./lib/metrics";
import { buildStructuredData, generateAnalystRecommendations, generateSeoSuggestions } from "./lib/seo";

type IconType = typeof LayoutDashboard;
type ApiStatus = "loading" | "live" | "error";

interface TrackEventInput {
  name: EventName;
  visitorId: string;
  sessionId: string;
  variantId?: VariantId;
  metadata?: GrowthEvent["metadata"];
}

interface SignupContext {
  visitorId: string;
  sessionId: string;
  variantId: VariantId;
}

const navItems: Array<{ id: AppView; label: string; icon: IconType }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "landing", label: "Landing Preview", icon: PanelTop },
  { id: "signup", label: "Signup Flow", icon: UserRoundCheck },
  { id: "experiments", label: "Experiments", icon: FlaskConical },
  { id: "seo", label: "SEO/AEO", icon: Search },
  { id: "analyst", label: "Analyst", icon: Sparkles }
];

const eventLabels: Record<EventName, string> = {
  page_viewed: "Page viewed",
  cta_clicked: "CTA clicked",
  signup_started: "Signup started",
  signup_completed: "Signup completed",
  onboarding_step_completed: "Onboarding step",
  onboarding_completed: "Onboarding complete"
};

function humanizeEventName(eventName: EventName): string {
  return eventName.split("_").join(" ");
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function App() {
  const [activeView, setActiveView] = useState<AppView>("dashboard");
  const [events, setEvents] = useState<GrowthEvent[]>(seededEvents);
  const [experiment, setExperimentState] = useState<Experiment>(seededExperiment);
  const [seoConfig, setSeoConfigState] = useState<SeoConfig>(seededSeoConfig);
  const [metrics, setMetrics] = useState<FunnelMetrics>(() => calculateFunnelMetrics(seededEvents));
  const [apiStatus, setApiStatus] = useState<ApiStatus>("loading");
  const [signupContext, setSignupContext] = useState<SignupContext>();

  const applyBackendState = useCallback((state: Awaited<ReturnType<typeof loadBackendState>>) => {
    setEvents(state.events);
    setExperimentState(state.experiment);
    setSeoConfigState(state.seoConfig);
    setMetrics(state.metrics);
    setApiStatus("live");
  }, []);

  const handleApiError = useCallback((error: unknown) => {
    console.error("FunnelLab API request failed", error);
    setApiStatus("error");
  }, []);

  useEffect(() => {
    let cancelled = false;
    setApiStatus("loading");
    loadBackendState()
      .then((state) => {
        if (!cancelled) applyBackendState(state);
      })
      .catch((error) => {
        if (!cancelled) handleApiError(error);
      });

    return () => {
      cancelled = true;
    };
  }, [applyBackendState, handleApiError]);

  const trackEvent = useCallback(
    async ({ name, visitorId, sessionId, variantId, metadata }: TrackEventInput) => {
      const resolvedVariantId = variantId ?? assignVariant(visitorId, experiment);
      try {
        const response = await postTrackEvent({
          name,
          visitorId,
          sessionId,
          experimentId: experiment.id,
          variantId: resolvedVariantId,
          metadata
        });
        setEvents((current) => [...current, response.event]);
        setMetrics(response.metrics);
        setApiStatus("live");
      } catch (error) {
        handleApiError(error);
      }
    },
    [experiment, handleApiError]
  );

  const simulateTraffic = async () => {
    try {
      const response = await simulateBackendTraffic(96);
      setEvents(response.events);
      setMetrics(response.metrics);
      setApiStatus("live");
    } catch (error) {
      handleApiError(error);
    }
  };

  const resetDemo = async () => {
    try {
      applyBackendState(await resetBackendSeed());
    } catch (error) {
      handleApiError(error);
    }
  };

  const saveExperiment = useCallback(
    async (nextExperiment: Experiment) => {
      const experimentWithTimestamp = { ...nextExperiment, updatedAt: new Date().toISOString() };
      setExperimentState(experimentWithTimestamp);
      try {
        const response = await persistExperiment(experimentWithTimestamp);
        setExperimentState(response.experiment);
        setMetrics(response.metrics);
        setApiStatus("live");
      } catch (error) {
        handleApiError(error);
      }
    },
    [handleApiError]
  );

  const saveSeoConfig = useCallback(
    (nextSeoConfig: SeoConfig) => {
      setSeoConfigState(nextSeoConfig);
      persistSeoConfig(nextSeoConfig)
        .then((response) => {
          setSeoConfigState(response.seoConfig);
          setApiStatus("live");
        })
        .catch(handleApiError);
    },
    [handleApiError]
  );

  const statusLabel: Record<ApiStatus, string> = {
    loading: "API connecting",
    live: "API live",
    error: "API offline"
  };

  const ActiveIcon = navItems.find((item) => item.id === activeView)?.icon ?? LayoutDashboard;

  return (
    <div className="app-shell">
      <aside className="side-nav" aria-label="Primary navigation">
        <div className="brand-lockup" aria-label="FunnelLab">
          <div className="brand-mark">
            <Split size={18} />
          </div>
          <div>
            <strong>FunnelLab</strong>
            <span>Growth lab</span>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={activeView === item.id ? "nav-item active" : "nav-item"}
                key={item.id}
                onClick={() => setActiveView(item.id)}
                type="button"
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="side-summary">
          <span>Active test</span>
          <strong>{experiment.name}</strong>
          <small>{formatNumber(events.length)} persisted events</small>
          <small>{statusLabel[apiStatus]}</small>
        </div>
      </aside>

      <main className="main-panel">
        <header className="top-bar">
          <div className="view-title">
            <div className="view-icon">
              <ActiveIcon size={20} />
            </div>
            <div>
              <p>FunnelLab - Signup, A/B Testing, SEO/AEO Growth Dashboard</p>
              <h1>{navItems.find((item) => item.id === activeView)?.label}</h1>
            </div>
          </div>
          <div className="top-actions">
            <button className="button ghost" onClick={resetDemo} type="button">
              <RefreshCw size={16} />
              Reset seed
            </button>
            <button className="button primary" onClick={simulateTraffic} type="button">
              <Play size={16} />
              Simulate traffic
            </button>
          </div>
        </header>

        {activeView === "dashboard" && (
          <DashboardPage metrics={metrics} experiment={experiment} setActiveView={setActiveView} />
        )}
        {activeView === "landing" && (
          <LandingPreview
            experiment={experiment}
            metrics={metrics}
            setActiveView={setActiveView}
            setSignupContext={setSignupContext}
            trackEvent={trackEvent}
          />
        )}
        {activeView === "signup" && (
          <SignupFlow experiment={experiment} signupContext={signupContext} trackEvent={trackEvent} />
        )}
        {activeView === "experiments" && (
          <ExperimentManager
            events={events}
            experiment={experiment}
            metrics={metrics}
            setExperiment={saveExperiment}
          />
        )}
        {activeView === "seo" && (
          <SeoManager metrics={metrics} seoConfig={seoConfig} setSeoConfig={saveSeoConfig} />
        )}
        {activeView === "analyst" && (
          <GrowthAnalyst metrics={metrics} experiment={experiment} setActiveView={setActiveView} />
        )}
      </main>
    </div>
  );
}

function DashboardPage({
  metrics,
  experiment,
  setActiveView
}: {
  metrics: FunnelMetrics;
  experiment: Experiment;
  setActiveView: (view: AppView) => void;
}) {
  const largestDropOff = identifyLargestDropOff(metrics);
  const bestVariant = [...metrics.variantPerformance].sort(
    (left, right) => right.signupConversionRate - left.signupConversionRate
  )[0];

  return (
    <div className="page-grid">
      <section className="metric-grid" aria-label="Growth metrics">
        <MetricCard
          icon={Eye}
          label="Page views"
          value={formatNumber(metrics.totals.pageViews)}
          detail={`${formatNumber(metrics.totals.ctaClicks)} CTA clicks`}
        />
        <MetricCard
          icon={MousePointerClick}
          label="Signup starts"
          value={formatNumber(metrics.totals.signupStarts)}
          detail={`${percentage(metrics.conversionRate)} view to signup completion`}
        />
        <MetricCard
          icon={CheckCircle2}
          label="Signup completions"
          value={formatNumber(metrics.totals.signupCompletions)}
          detail={`${percentage(metrics.signupCompletionRate)} start to finish`}
        />
        <MetricCard
          icon={Target}
          label="Onboarding completions"
          value={formatNumber(metrics.totals.onboardingCompletions)}
          detail={`${percentage(metrics.dropOffRate)} total drop-off`}
        />
      </section>

      <section className="content-band two-column">
        <div className="panel wide">
          <PanelHeader
            icon={BarChart3}
            kicker="Conversion funnel"
            title="Signup path health"
            action={
              <button className="icon-button" onClick={() => setActiveView("signup")} title="Open signup flow" type="button">
                <ArrowRight size={17} />
              </button>
            }
          />
          <div className="funnel-list">
            {metrics.funnel.map((step) => {
              const width = metrics.totals.pageViews === 0 ? 0 : Math.max(5, (step.count / metrics.totals.pageViews) * 100);
              return (
                <div className="funnel-row" key={step.key}>
                  <div className="funnel-label">
                    <strong>{step.label}</strong>
                    <span>{formatNumber(step.count)}</span>
                  </div>
                  <div className="bar-track" aria-hidden="true">
                    <div className="bar-fill" style={{ width: `${Math.min(100, width)}%` }} />
                  </div>
                  <div className="funnel-meta">
                    <span>{percentage(step.conversionFromPrevious)} retained</span>
                    <span>{percentage(step.dropOffFromPrevious)} drop-off</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={Gauge} kicker="Focus area" title="Largest leak" />
          <div className="callout warm">
            <span>{largestDropOff.label}</span>
            <strong>{percentage(largestDropOff.dropOffFromPrevious)} drop-off</strong>
            <p>Prioritize copy and friction tests around this stage before spending more on traffic.</p>
          </div>
          <div className="mini-stack">
            <MetricLine label="Onboarding step events" value={formatNumber(metrics.totals.onboardingStepCompletions)} />
            <MetricLine label="Best signup variant" value={`Variant ${bestVariant.variantId}`} />
            <MetricLine label="Active experiment" value={experiment.status} />
          </div>
        </div>
      </section>

      <section className="content-band two-column">
        <div className="panel">
          <PanelHeader icon={FlaskConical} kicker="Active experiments" title={experiment.name} />
          <div className="experiment-split">
            {experiment.variants.map((variant) => {
              const performance = metrics.variantPerformance.find((item) => item.variantId === variant.id);
              return (
                <div className="variant-tile" key={variant.id}>
                  <div className="variant-badge">Variant {variant.id}</div>
                  <strong>{variant.headline}</strong>
                  <span>{variant.cta}</span>
                  <div className="variant-stat">
                    <span>{formatNumber(performance?.visitors ?? 0)} visitors</span>
                    <b>{percentage(performance?.signupConversionRate ?? 0)}</b>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={Activity} kicker="Event stream" title="Recent tracking" />
          <EventStream events={metrics.recentEvents} />
        </div>
      </section>

      <section className="panel">
        <PanelHeader icon={LineChart} kicker="Daily trend" title="Traffic to completions" />
        <div className="trend-grid" aria-label="Daily trend chart">
          {metrics.dailyTrend.slice(-12).map((day) => {
            const max = Math.max(...metrics.dailyTrend.map((item) => item.pageViews), 1);
            return (
              <div className="trend-day" key={day.date}>
                <div className="trend-bars">
                  <span style={{ height: `${Math.max(8, (day.pageViews / max) * 100)}%` }} />
                  <span style={{ height: `${Math.max(8, (day.signupCompletions / max) * 100)}%` }} />
                  <span style={{ height: `${Math.max(8, (day.onboardingCompletions / max) * 100)}%` }} />
                </div>
                <small>{day.date.slice(5)}</small>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function LandingPreview({
  experiment,
  metrics,
  setActiveView,
  setSignupContext,
  trackEvent
}: {
  experiment: Experiment;
  metrics: FunnelMetrics;
  setActiveView: (view: AppView) => void;
  setSignupContext: (context: SignupContext) => void;
  trackEvent: (input: TrackEventInput) => void;
}) {
  const [variantId, setVariantId] = useState<VariantId>("A");
  const [visitorId, setVisitorId] = useState("preview-visitor-014");
  const sessionId = `${visitorId}-landing`;
  const variant = getVariant(experiment, variantId);
  const performance = metrics.variantPerformance.find((item) => item.variantId === variantId);

  const record = (name: EventName, metadata?: GrowthEvent["metadata"]) => {
    trackEvent({ name, visitorId, sessionId, variantId, metadata });
  };

  const openSignupFlow = () => {
    setSignupContext({ visitorId, sessionId, variantId });
    setActiveView("signup");
  };

  return (
    <div className="page-grid">
      <section className="content-band two-column landing-layout">
        <div className="panel controls-panel">
          <PanelHeader icon={Split} kicker="Variant preview" title="Landing copy switcher" />
          <div className="segmented" role="group" aria-label="Variant">
            {experiment.variants.map((item) => (
              <button
                className={item.id === variantId ? "selected" : ""}
                key={item.id}
                onClick={() => setVariantId(item.id)}
                type="button"
              >
                Variant {item.id}
              </button>
            ))}
          </div>
          <label className="field">
            <span>Visitor id</span>
            <input value={visitorId} onChange={(event) => setVisitorId(event.target.value)} />
          </label>
          <div className="action-stack">
            <button className="button secondary" onClick={() => record("page_viewed", { surface: "landing_preview" })} type="button">
              <Eye size={16} />
              Record view
            </button>
            <button
              className="button primary"
              onClick={() => {
                record("cta_clicked", { cta: variant.cta });
                openSignupFlow();
              }}
              type="button"
            >
              <MousePointerClick size={16} />
              Click CTA
            </button>
          </div>
          <div className="mini-stack">
            <MetricLine label="Preview visitors" value={formatNumber(performance?.visitors ?? 0)} />
            <MetricLine label="Signup conversion" value={percentage(performance?.signupConversionRate ?? 0)} />
            <MetricLine label="Allocation" value={`${variant.allocation}%`} />
          </div>
        </div>

        <div className="landing-preview">
          <div className="preview-nav">
            <strong>FunnelLab</strong>
            <span>Experiment {variantId}</span>
          </div>
          <div className="preview-hero">
            <div className="hero-copy">
              <div className="eyebrow">Signup analytics workspace</div>
              <h2>{variant.headline}</h2>
              <p>{variant.subheadline}</p>
              <div className="hero-actions">
                <button
                  onClick={() => {
                    record("cta_clicked", { cta: variant.cta, placement: "hero" });
                    openSignupFlow();
                  }}
                  type="button"
                >
                  {variant.cta}
                  <ArrowRight size={16} />
                </button>
                <button onClick={() => record("cta_clicked", { cta: "View proof", placement: "hero" })} type="button">
                  View proof
                </button>
              </div>
            </div>
            <div className="proof-board" aria-label="Landing proof metrics">
              <div>
                <span>Starts</span>
                <strong>{formatNumber(metrics.totals.signupStarts)}</strong>
              </div>
              <div>
                <span>Completions</span>
                <strong>{formatNumber(metrics.totals.signupCompletions)}</strong>
              </div>
              <div>
                <span>SEO blocks</span>
                <strong>3</strong>
              </div>
            </div>
          </div>
          <div className="preview-strip">
            <span>Local events</span>
            <span>A/B copy</span>
            <span>Signup path</span>
            <span>Answer-ready SEO</span>
          </div>
        </div>
      </section>
    </div>
  );
}

function SignupFlow({
  experiment,
  signupContext,
  trackEvent
}: {
  experiment: Experiment;
  signupContext?: SignupContext;
  trackEvent: (input: TrackEventInput) => void;
}) {
  const initialVisitorId = signupContext?.visitorId ?? "signup-demo-029";
  const [stepIndex, setStepIndex] = useState(0);
  const [visitorId, setVisitorId] = useState(initialVisitorId);
  const [sessionId, setSessionId] = useState(signupContext?.sessionId ?? `${initialVisitorId}-signup`);
  const [formState, setFormState] = useState({
    email: "growth.lead@example.com",
    company: "Northstar Reads",
    goal: "Improve signup completion",
    channel: "Organic search"
  });
  const [assignment, setAssignment] = useState(() =>
    signupContext?.visitorId === visitorId
      ? { ...explainAssignment(visitorId, experiment), variantId: signupContext.variantId }
      : explainAssignment(visitorId, experiment)
  );

  useEffect(() => {
    let cancelled = false;

    const contextAssignment =
      signupContext?.visitorId === visitorId
        ? { ...explainAssignment(visitorId, experiment), variantId: signupContext.variantId }
        : undefined;
    const fallbackAssignment = contextAssignment ?? explainAssignment(visitorId, experiment);
    setAssignment(fallbackAssignment);
    if (contextAssignment) return undefined;

    getExperimentAssignment(visitorId)
      .then((serverAssignment) => {
        if (!cancelled) setAssignment(serverAssignment);
      })
      .catch(() => {
        if (!cancelled) setAssignment(fallbackAssignment);
      });

    return () => {
      cancelled = true;
    };
  }, [visitorId, experiment, signupContext]);

  useEffect(() => {
    if (!signupContext) return;
    setVisitorId(signupContext.visitorId);
    setSessionId(signupContext.sessionId);
    setStepIndex(0);
  }, [signupContext]);

  const variantId = assignment.variantId;
  const variant = getVariant(experiment, variantId);

  const steps = [
    { label: "Account", event: "signup_started" as EventName },
    { label: "Team", event: "signup_completed" as EventName },
    { label: "Workspace", event: "onboarding_step_completed" as EventName },
    { label: "Goals", event: "onboarding_step_completed" as EventName },
    { label: "Activation", event: "onboarding_completed" as EventName }
  ];

  const start = () => {
    trackEvent({ name: "page_viewed", visitorId, sessionId, variantId, metadata: { surface: "signup_flow" } });
    trackEvent({ name: "signup_started", visitorId, sessionId, variantId, metadata: { variantHeadline: variant.headline } });
    setStepIndex(1);
  };

  const updateVisitorId = (nextVisitorId: string) => {
    setVisitorId(nextVisitorId);
    setSessionId(`${nextVisitorId}-signup`);
  };

  const advance = () => {
    const step = steps[stepIndex];
    if (!step) return;
    trackEvent({
      name: step.event,
      visitorId,
      sessionId,
      variantId,
      metadata: { step: step.label.toLowerCase(), channel: formState.channel }
    });
    setStepIndex((current) => Math.min(current + 1, steps.length));
  };

  const isComplete = stepIndex >= steps.length;

  return (
    <div className="page-grid">
      <section className="content-band two-column signup-layout">
        <div className="panel controls-panel">
          <PanelHeader icon={ClipboardList} kicker="Tracked flow" title="Signup and onboarding" />
          <label className="field">
            <span>Visitor id</span>
            <input value={visitorId} onChange={(event) => updateVisitorId(event.target.value)} />
          </label>
          <div className="assignment-chip">
            <Split size={15} />
            Variant {variantId}: {variant.cta}
          </div>
          <div className="stepper" aria-label="Signup progress">
            {steps.map((step, index) => (
              <div className={index < stepIndex ? "done" : index === stepIndex ? "current" : ""} key={step.label}>
                <span>{index + 1}</span>
                <strong>{step.label}</strong>
              </div>
            ))}
          </div>
        </div>

        <div className="panel form-panel">
          <PanelHeader icon={UserRoundCheck} kicker="Demo account" title={isComplete ? "Activation complete" : steps[stepIndex]?.label ?? "Account"} />
          {!isComplete ? (
            <>
              <div className="form-grid">
                <label className="field">
                  <span>Email</span>
                  <input
                    value={formState.email}
                    onChange={(event) => setFormState((current) => ({ ...current, email: event.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Company</span>
                  <input
                    value={formState.company}
                    onChange={(event) => setFormState((current) => ({ ...current, company: event.target.value }))}
                  />
                </label>
                <label className="field">
                  <span>Primary goal</span>
                  <select
                    value={formState.goal}
                    onChange={(event) => setFormState((current) => ({ ...current, goal: event.target.value }))}
                  >
                    <option>Improve signup completion</option>
                    <option>Increase onboarding activation</option>
                    <option>Validate landing page copy</option>
                  </select>
                </label>
                <label className="field">
                  <span>Acquisition channel</span>
                  <select
                    value={formState.channel}
                    onChange={(event) => setFormState((current) => ({ ...current, channel: event.target.value }))}
                  >
                    <option>Organic search</option>
                    <option>Paid social</option>
                    <option>Referral</option>
                    <option>Email</option>
                  </select>
                </label>
              </div>
              <div className="flow-actions">
                {stepIndex === 0 ? (
                  <button className="button primary" onClick={start} type="button">
                    <Play size={16} />
                    Start signup
                  </button>
                ) : (
                  <button className="button primary" onClick={advance} type="button">
                    <CheckCircle2 size={16} />
                    Complete {steps[stepIndex].label}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="complete-state">
              <CheckCircle2 size={40} />
              <h2>Workspace activated</h2>
              <p>All signup and onboarding events were written to the durable local backend for this visitor.</p>
              <button className="button secondary" onClick={() => setStepIndex(0)} type="button">
                <RefreshCw size={16} />
                Run another flow
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function ExperimentManager({
  events,
  experiment,
  metrics,
  setExperiment
}: {
  events: GrowthEvent[];
  experiment: Experiment;
  metrics: FunnelMetrics;
  setExperiment: (experiment: Experiment) => void;
}) {
  const [draft, setDraft] = useState(experiment);
  const [visitorId, setVisitorId] = useState("visitor-affirm-204");
  const assignment = explainAssignment(visitorId, draft);

  useEffect(() => setDraft(experiment), [experiment]);

  const updateVariant = (variantId: VariantId, patch: Partial<ExperimentVariant>) => {
    setDraft((current) => ({
      ...current,
      variants: current.variants.map((variant) => (variant.id === variantId ? { ...variant, ...patch } : variant))
    }));
  };

  const save = () => {
    setExperiment({ ...draft, updatedAt: new Date().toISOString() });
  };

  return (
    <div className="page-grid">
      <section className="content-band two-column">
        <div className="panel">
          <PanelHeader icon={FlaskConical} kicker="Experiment manager" title="A/B assignment logic" />
          <label className="field">
            <span>Visitor id</span>
            <input value={visitorId} onChange={(event) => setVisitorId(event.target.value)} />
          </label>
          <div className="assignment-card">
            <div className="variant-badge">Assigned variant {assignment.variantId}</div>
            <strong>Bucket {assignment.bucket}</strong>
            <p>{assignment.rule}</p>
          </div>
          <div className="mini-stack">
            <MetricLine label="Stored events" value={formatNumber(events.length)} />
            <MetricLine label="Primary metric" value={humanizeEventName(draft.primaryMetric)} />
            <MetricLine label="Status" value={draft.status} />
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={BarChart3} kicker="Variant conversion" title="Performance by branch" />
          <div className="table">
            <div className="table-row table-head">
              <span>Variant</span>
              <span>Visitors</span>
              <span>Signup CVR</span>
              <span>Onboarding</span>
            </div>
            {metrics.variantPerformance.map((variant) => (
              <div className="table-row" key={variant.variantId}>
                <strong>{variant.variantId}</strong>
                <span>{formatNumber(variant.visitors)}</span>
                <span>{percentage(variant.signupConversionRate)}</span>
                <span>{percentage(variant.onboardingConversionRate)}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="panel">
        <PanelHeader
          icon={Pencil}
          kicker="Copy editor"
          title="Landing experiment copy"
          action={
            <button className="button primary" onClick={save} type="button">
              <Save size={16} />
              Save experiment
            </button>
          }
        />
        <div className="variant-editor-grid">
          {draft.variants.map((variant) => (
            <div className="editor-block" key={variant.id}>
              <div className="variant-badge">Variant {variant.id}</div>
              <label className="field">
                <span>Headline</span>
                <input value={variant.headline} onChange={(event) => updateVariant(variant.id, { headline: event.target.value })} />
              </label>
              <label className="field">
                <span>Subheadline</span>
                <textarea
                  value={variant.subheadline}
                  onChange={(event) => updateVariant(variant.id, { subheadline: event.target.value })}
                />
              </label>
              <label className="field">
                <span>CTA</span>
                <input value={variant.cta} onChange={(event) => updateVariant(variant.id, { cta: event.target.value })} />
              </label>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function SeoManager({
  metrics,
  seoConfig,
  setSeoConfig
}: {
  metrics: FunnelMetrics;
  seoConfig: SeoConfig;
  setSeoConfig: (config: SeoConfig) => void;
}) {
  const [draft, setDraft] = useState(seoConfig);
  const suggestions = generateSeoSuggestions(draft, metrics);
  const structuredData = buildStructuredData(draft);

  useEffect(() => setDraft(seoConfig), [seoConfig]);

  const updateFaq = (index: number, patch: Partial<SeoFaq>) => {
    setDraft((current) => ({
      ...current,
      faqs: current.faqs.map((faq, faqIndex) => (faqIndex === index ? { ...faq, ...patch } : faq))
    }));
  };

  const save = () => {
    setSeoConfig(draft);
  };

  const updateDraft = (patch: Partial<SeoConfig>) => {
    setDraft((current) => {
      return {
        ...current,
        ...patch
      };
    });
  };

  return (
    <div className="page-grid">
      <section className="content-band two-column seo-layout">
        <div className="panel">
          <PanelHeader
            icon={Search}
            kicker="SEO/AEO manager"
            title="Metadata and answer blocks"
            action={
              <button className="button primary" onClick={save} type="button">
                <Save size={16} />
                Save SEO/AEO
              </button>
            }
          />
          <div className="form-grid single">
            <label className="field">
              <span>Title</span>
              <input value={draft.title} onChange={(event) => updateDraft({ title: event.target.value })} />
            </label>
            <label className="field">
              <span>Meta description</span>
              <textarea
                value={draft.metaDescription}
                onChange={(event) => updateDraft({ metaDescription: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Canonical URL</span>
              <input
                value={draft.canonicalUrl}
                onChange={(event) => updateDraft({ canonicalUrl: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Audience</span>
              <input value={draft.audience} onChange={(event) => updateDraft({ audience: event.target.value })} />
            </label>
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={PanelTop} kicker="Search preview" title="Snippet shape" />
          <div className="search-preview">
            <span>{draft.canonicalUrl}</span>
            <strong>{draft.title}</strong>
            <p>{draft.metaDescription}</p>
          </div>
          <div className="suggestion-panel">
            <div className="panel-mini-title">
              <Wand2 size={16} />
              Local copy suggestions
            </div>
            {suggestions.map((suggestion) => (
              <p key={suggestion}>{suggestion}</p>
            ))}
          </div>
        </div>
      </section>

      <section className="content-band two-column">
        <div className="panel">
          <PanelHeader icon={Bot} kicker="FAQ answer blocks" title="AEO content" />
          <div className="faq-list">
            {draft.faqs.map((faq, index) => (
              <div className="faq-editor" key={`${faq.question}-${index}`}>
                <label className="field">
                  <span>Question</span>
                  <input value={faq.question} onChange={(event) => updateFaq(index, { question: event.target.value })} />
                </label>
                <label className="field">
                  <span>Answer</span>
                  <textarea value={faq.answer} onChange={(event) => updateFaq(index, { answer: event.target.value })} />
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={FileJson} kicker="Structured data" title="JSON-LD preview" />
          <pre className="json-preview">{JSON.stringify(structuredData, null, 2)}</pre>
        </div>
      </section>
    </div>
  );
}

function GrowthAnalyst({
  metrics,
  experiment,
  setActiveView
}: {
  metrics: FunnelMetrics;
  experiment: Experiment;
  setActiveView: (view: AppView) => void;
}) {
  const recommendations = generateAnalystRecommendations(metrics);
  const largestDropOff = identifyLargestDropOff(metrics);
  const variantPerformance = [...metrics.variantPerformance].sort(
    (left, right) => right.signupConversionRate - left.signupConversionRate
  );
  const winner = variantPerformance[0];
  const challenger = variantPerformance[1];

  return (
    <div className="page-grid">
      <section className="content-band two-column analyst-layout">
        <div className="panel analyst-hero">
          <PanelHeader icon={Sparkles} kicker="Growth analyst" title="Deterministic readout" />
          <div className="analyst-score">
            <span>Funnel conversion</span>
            <strong>{percentage(metrics.conversionRate)}</strong>
            <p>
              The strongest near-term move is around {largestDropOff.label.toLowerCase()}, then copy validation
              against the active hero experiment.
            </p>
          </div>
          <div className="action-stack horizontal">
            <button className="button primary" onClick={() => setActiveView("experiments")} type="button">
              <FlaskConical size={16} />
              Open experiment
            </button>
            <button className="button secondary" onClick={() => setActiveView("seo")} type="button">
              <Search size={16} />
              Open SEO/AEO
            </button>
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={TrendingUp} kicker="Variant read" title="Winner signal" />
          <div className="callout cool">
            <span>Leading branch</span>
            <strong>Variant {winner.variantId}</strong>
            <p>
              {percentage(winner.signupConversionRate)} signup conversion vs{" "}
              {percentage(challenger?.signupConversionRate ?? 0)} for variant {challenger?.variantId ?? "N/A"}.
            </p>
          </div>
          <div className="mini-stack">
            <MetricLine label="Experiment" value={experiment.name} />
            <MetricLine label="Primary metric" value={humanizeEventName(experiment.primaryMetric)} />
            <MetricLine label="Onboarding completion" value={percentage(metrics.onboardingCompletionRate)} />
          </div>
        </div>
      </section>

      <section className="content-band two-column">
        <div className="panel">
          <PanelHeader icon={Target} kicker="Recommendations" title="Next tests" />
          <div className="recommendation-list">
            {recommendations.map((recommendation, index) => (
              <div className="recommendation" key={recommendation}>
                <span>{index + 1}</span>
                <p>{recommendation}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="panel">
          <PanelHeader icon={Wand2} kicker="Copy recommendations" title="Experiment briefs" />
          <div className="copy-briefs">
            <div>
              <strong>Headline test</strong>
              <p>Reduce signup uncertainty in 2 minutes, then prove it in onboarding.</p>
            </div>
            <div>
              <strong>CTA test</strong>
              <p>Replace "start" language with a diagnostic promise tied to the largest leak.</p>
            </div>
            <div>
              <strong>FAQ test</strong>
              <p>Answer how assignment stays stable across sessions and why that matters for trust.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  detail
}: {
  icon: IconType;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-icon">
        <Icon size={19} />
      </div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

function PanelHeader({
  icon: Icon,
  kicker,
  title,
  action
}: {
  icon: IconType;
  kicker: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="panel-header">
      <div>
        <span className="kicker">
          <Icon size={15} />
          {kicker}
        </span>
        <h2>{title}</h2>
      </div>
      {action}
    </div>
  );
}

function MetricLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-line">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function EventStream({ events }: { events: GrowthEvent[] }) {
  return (
    <div className="event-stream">
      {events.map((event) => (
        <div className="event-item" key={event.id}>
          <span className={`event-dot ${event.variantId?.toLowerCase() ?? "none"}`} />
          <div>
            <strong>{eventLabels[event.name]}</strong>
            <span>
              {event.visitorId} {event.variantId ? `- Variant ${event.variantId}` : ""}
            </span>
          </div>
          <time>{formatDate(event.timestamp)}</time>
        </div>
      ))}
    </div>
  );
}

export default App;
