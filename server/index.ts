import "./env";
import { createApiServer } from "./app";
import { JsonStore } from "./store";

const port = Number(process.env.FUNNELLAB_API_PORT ?? process.env.PORT ?? 8787);
const host = process.env.FUNNELLAB_API_HOST ?? process.env.HOST ?? "127.0.0.1";
const store = new JsonStore();

await store.read();

const server = createApiServer(store);

server.listen(port, host, () => {
  console.log(`FunnelLab API listening at http://${host}:${port}`);
  console.log(`Data path: ${store.filePath}`);
});
