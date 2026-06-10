import "../env";
import { JsonStore } from "../store";

const store = new JsonStore();
const state = await store.reset();

console.log(`Seeded FunnelLab store at ${store.filePath}`);
console.log(`Events: ${state.events.length}`);
console.log(`Experiment: ${state.experiment.name}`);
