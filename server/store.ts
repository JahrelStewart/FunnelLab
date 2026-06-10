import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Experiment, GrowthEvent, SeoConfig } from "../src/types";
import { seededEvents, seededExperiment, seededSeoConfig } from "../src/data/seed";

export interface FunnelStoreState {
  version: 1;
  updatedAt: string;
  events: GrowthEvent[];
  experiment: Experiment;
  seoConfig: SeoConfig;
}

const serverDir = dirname(fileURLToPath(import.meta.url));
const defaultDataPath = resolve(serverDir, "data", "funnellab-store.json");

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function looksLikeObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getStorePath(): string {
  return process.env.FUNNELLAB_DATA_PATH
    ? resolve(process.env.FUNNELLAB_DATA_PATH)
    : defaultDataPath;
}

export function createSeedState(): FunnelStoreState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    events: cloneJson(seededEvents),
    experiment: cloneJson(seededExperiment),
    seoConfig: cloneJson(seededSeoConfig)
  };
}

export function migrateStoreState(input: unknown): FunnelStoreState {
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

export class JsonStore {
  readonly filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath = getStorePath()) {
    this.filePath = filePath;
  }

  async read(): Promise<FunnelStoreState> {
    try {
      const raw = await readFile(this.filePath, "utf8");
      return migrateStoreState(JSON.parse(raw));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        const seed = createSeedState();
        await this.write(seed);
        return seed;
      }
      throw error;
    }
  }

  async write(state: FunnelStoreState): Promise<void> {
    await mkdir(dirname(this.filePath), { recursive: true });
    const normalized = migrateStoreState(state);
    const temporaryPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(normalized, null, 2)}\n`, "utf8");
    await rename(temporaryPath, this.filePath);
  }

  async update(mutator: (state: FunnelStoreState) => FunnelStoreState | Promise<FunnelStoreState>): Promise<FunnelStoreState> {
    const operation = this.writeQueue.then(async () => {
      const current = await this.read();
      const next = await mutator(cloneJson(current));
      const normalized = migrateStoreState({ ...next, updatedAt: new Date().toISOString() });
      await this.write(normalized);
      return normalized;
    });

    this.writeQueue = operation.then(
      () => undefined,
      () => undefined
    );

    return operation;
  }

  async reset(): Promise<FunnelStoreState> {
    const seed = createSeedState();
    await this.write(seed);
    return seed;
  }
}
