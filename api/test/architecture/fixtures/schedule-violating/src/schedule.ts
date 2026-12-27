// Synthetic fixture: a schedule entry that reaches past the service to the schema. Violating.
import { alphaTable } from "./schema/alpha";

export const schedule = [{ module: "alpha", name: "sync", run: async () => void alphaTable }];
