import { spawn } from "node:child_process";

const commands = [
  { name: "api", command: "npm", args: ["run", "dev:api"] },
  { name: "web", command: "npm", args: ["run", "dev:web"] }
];

const childEnv = { ...process.env };
if (!childEnv.NO_COLOR) childEnv.FORCE_COLOR = "1";

const children = commands.map(({ name, command, args }) => {
  const child = spawn(command, args, {
    stdio: "pipe",
    env: childEnv
  });

  child.stdout.on("data", (chunk) => process.stdout.write(`[${name}] ${chunk}`));
  child.stderr.on("data", (chunk) => process.stderr.write(`[${name}] ${chunk}`));
  return child;
});

function stopAll(signal = "SIGTERM") {
  children.forEach((child) => {
    if (!child.killed) child.kill(signal);
  });
}

children.forEach((child) => {
  child.on("exit", (code) => {
    if (code && code !== 0) {
      stopAll();
      process.exit(code);
    }
  });
});

process.on("SIGINT", () => {
  stopAll("SIGINT");
  process.exit(0);
});

process.on("SIGTERM", () => {
  stopAll("SIGTERM");
  process.exit(0);
});
