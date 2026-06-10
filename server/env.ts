import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const serverDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(serverDir, "..");
const envPath = resolve(projectRoot, ".env");

function stripInlineComment(value: string): string {
  let quote: string | undefined;

  for (let index = 0; index < value.length; index += 1) {
    const character = value[index];
    if ((character === `"` || character === "'") && value[index - 1] !== "\\") {
      quote = quote === character ? undefined : quote ?? character;
    }
    if (character === "#" && !quote && /\s/.test(value[index - 1] ?? " ")) {
      return value.slice(0, index).trim();
    }
  }

  return value.trim();
}

function normalizeValue(value: string): string {
  const trimmed = stripInlineComment(value);
  const quote = trimmed[0];
  if ((quote === `"` || quote === "'") && trimmed.endsWith(quote)) {
    const inner = trimmed.slice(1, -1);
    return quote === `"`
      ? inner.replace(/\\n/g, "\n").replace(/\\"/g, `"`).replace(/\\\\/g, "\\")
      : inner.replace(/\\'/g, "'");
  }
  return trimmed;
}

function loadProjectEnv(): void {
  if (!existsSync(envPath)) return;

  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(trimmed);
    if (!match) continue;

    const [, key, rawValue] = match;
    process.env[key] ??= normalizeValue(rawValue);
  }
}

loadProjectEnv();
