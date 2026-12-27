// Synthetic fixture: a schedule entry that only calls its module's service. Allowed.
import { syncAlpha } from "./services/alpha";

export const schedule = [{ module: "alpha", name: "sync", run: syncAlpha }];
