// Synthetic fixture: schedule entries that reach past the service to the schema and a connector. Violating.
import { fetchAlpha } from "./connectors/alpha/provider";
import { alphaTable } from "./schema/alpha";

export const schedule = [
  { module: "alpha", name: "sync", run: async () => void alphaTable },
  { module: "alpha", name: "fetch", run: fetchAlpha },
];
