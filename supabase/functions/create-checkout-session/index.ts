// Free-first release fallback. Retain the existing gateway JWT setting.
import { pausedCheckout } from "./paused-checkout.mjs";

Deno.serve(pausedCheckout);
