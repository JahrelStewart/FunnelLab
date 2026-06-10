import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

function readPort(value: string | undefined, fallback: number): number {
  const port = Number(value);
  return Number.isInteger(port) && port > 0 ? port : fallback;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiHost = env.FUNNELLAB_API_HOST ?? env.HOST ?? "127.0.0.1";
  const apiPort = readPort(env.FUNNELLAB_API_PORT ?? env.PORT, 8787);
  const webHost = env.FUNNELLAB_WEB_HOST ?? "127.0.0.1";
  const webPort = readPort(env.FUNNELLAB_WEB_PORT, 5174);
  const apiBaseUrl = env.VITE_FUNNELLAB_API_BASE_URL?.replace(/\/$/, "");
  const base = env.VITE_BASE_PATH ?? "./";

  return {
    base,
    plugins: [react()],
    server: {
      host: webHost,
      port: webPort,
      strictPort: true,
      proxy: {
        "/api": {
          target: apiBaseUrl || `http://${apiHost}:${apiPort}`,
          changeOrigin: true
        }
      }
    }
  };
});
