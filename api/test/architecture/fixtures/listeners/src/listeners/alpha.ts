// Synthetic fixture: module "alpha"'s listener imports only events/ and its own service. Allowed.
import { ping } from "../events/index";
import { describeAlpha } from "../services/alpha";

export const onPing = () => `${ping}:${describeAlpha()}`;
