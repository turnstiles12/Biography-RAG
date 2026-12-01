// Cloudflare Worker that fronts the Next.js app running in a Cloudflare Container (built from ../Dockerfile).
// All state lives in Postgres (PlanetScale), so a single container instance is enough.
import { Container, getContainer } from "@cloudflare/containers";

interface Env {
  BIO_APP: DurableObjectNamespace<BioApp>;
  // Secrets (wrangler secret put ...)
  DATABASE_URL: string;
  ANTHROPIC_API_KEY?: string;
  // Plain vars from wrangler.jsonc, forwarded to the container as environment variables.
  [key: string]: unknown;
}

// Worker-only bindings that must not be forwarded to the container.
const NOT_FORWARDED = new Set(["BIO_APP"]);

export class BioApp extends Container<Env> {
  defaultPort = 3000;
  // Runs and indexing are background work inside the Node process; keep it alive well past the last request.
  sleepAfter = "2h";

  constructor(ctx: DurableObjectState<{}>, env: Env) {
    super(ctx, env);
    const vars: Record<string, string> = {};
    for (const [k, v] of Object.entries(env)) {
      if (!NOT_FORWARDED.has(k) && typeof v === "string" && v !== "") vars[k] = v;
    }
    this.envVars = vars;
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Overwrite X-Forwarded-For with the real client IP so the app's per-IP rate limits can't be spoofed
    // (the app reads the right-most entry with TRUSTED_PROXY_HOPS=1).
    const headers = new Headers(request.headers);
    const ip = request.headers.get("cf-connecting-ip");
    if (ip) headers.set("x-forwarded-for", ip);
    headers.set("x-forwarded-proto", new URL(request.url).protocol.replace(":", ""));
    headers.set("x-forwarded-host", new URL(request.url).host);
    return getContainer(env.BIO_APP).fetch(new Request(request, { headers }));
  },
};
