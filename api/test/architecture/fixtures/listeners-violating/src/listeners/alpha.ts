// Synthetic fixture: module "alpha"'s listener imports another module's service. Violating.
import { describeBeta } from "../services/beta";

export const onPing = () => describeBeta();
