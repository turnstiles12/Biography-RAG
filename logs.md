# Deployment log: Biography RAG on Cloudflare

Progress and changes made while getting the app running on a public website.
Times are US Eastern (UTC−5). Secrets (database URL, API keys) are never written here.

**Current status (2026-12-01, evening):** blocked. The Worker deploys, but the container can't be
created because the Cloudflare account doesn't have Containers access. Workers Paid was paid for, but it
doesn't show as active in the dashboard yet (see [Open issues](#open-issues)).

---

## Deployment approach

| Piece | Choice | Why |
|---|---|---|
| App runtime | **Cloudflare Container** (`standard-1`: ½ vCPU, 4 GiB) running the existing Next.js Docker image | The app needs a long-running Node process: local ONNX embeddings (~130 MB model), PDF parsing, multi-minute background runs. A plain Worker can't do this (10 ms CPU on the free plan, 3 MB size limit). |
| Front door | **Cloudflare Worker** (`worker/index.ts`) that forwards every request to the container | Required by Cloudflare Containers; it also passes the visitor's real IP to the app for rate limiting. |
| Database | **Neon** Postgres (free tier) with the `pgvector` extension | Cloudflare doesn't host Postgres; Neon's free tier supports pgvector. |
| Deploys | **Workers Builds** (GitHub integration): each push to `main` builds and deploys | |
| Cost | Workers Paid plan ($5/month), needed for Containers | There is no free-plan way to run the app as built on Cloudflare. A free Cloudflare Tunnel from a local PC was considered and not chosen. |

---

## Timeline

### 2026-11-22: Initial commit (`fbe1977`)
The full app: Next.js app, Postgres + pgvector schema, Dockerfile, docker-compose, seed and canary scripts.

### 2026-12-01 17:47: Cloudflare setup (`510c149`, "FIxed bugs")
Added the Cloudflare Worker + Container deployment:
- `wrangler.jsonc`: Worker config, container (`BioApp` built from `./Dockerfile`, `standard-1`,
  `max_instances: 1`), Durable Object binding, and the app's non-secret environment variables.
- `worker/index.ts`: Worker that forwards requests to the container. It sets `X-Forwarded-For` to the
  real client IP, sets `X-Forwarded-Proto`/`-Host`, and keeps the container awake for 2 hours after the
  last request so background runs can finish.
- `worker/package.json`: Wrangler and `@cloudflare/containers`, kept separate from the app's dependencies.
- `package.json`: added `npm run cf` (wrangler) and `npm run cf:deploy`.
- `Dockerfile`: Node 22 to Node 24.
- `tsconfig.json`: excludes `worker/` from the app's type check.
- `.gitignore` / `.dockerignore`: ignore `.wrangler`, `.dev.vars*` and `.env.production`, and keep the
  worker files out of the Docker image.

### 2026-12-01: Account and service setup (done by Mason in dashboards)
- Upgraded to **Workers Paid** (receipt received; see Open issues).
- Created the **Neon** database. Its connection strings are in the local `.env`, which is not committed.
- Connected the Cloudflare account to the **GitHub repo** (`turnstiles12/Biography-RAG`) for automatic deploys.
- Set Worker secrets **`DATABASE_URL`** (direct, non-pooled Neon URL) and **`ANTHROPIC_API_KEY`**.
  Confirmed both appear in `wrangler secret list`.
- Decided **not** to upload the whole `.env` to Cloudflare. Non-secret settings live in
  `wrangler.jsonc` `vars`, which is re-applied on every deploy (dashboard-only variables get overwritten).

### 2026-12-01 18:01: Custom subdomain (`34dddb2`, "Subdomain availability")
Requested: serve the app at **`biography.shulchangavoah.com`**.
- `wrangler.jsonc`: added `routes` with the subdomain as a Worker **custom domain** (Cloudflare creates the
  DNS record and TLS certificate).
- `NEXT_PUBLIC_APP_URL` set to `https://biography.shulchangavoah.com`. The app uses it for CORS, CSRF origin
  checks, secure cookies and page metadata.
- Added `image_vars` so the same URL is passed as a Docker build argument. It's read at build time for the
  HSTS header and page metadata.

### 2026-12-01 18:04: Build failure: onnxruntime CUDA download
Workers Builds failed during `npm clean-install`:
```
onnxruntime-node ... Downloading onnxruntime-linux-x64-gpu-1.21.0.tgz
Error: Failed to download the binaries: 404 Not Found.
```
Cause: on Linux x64, `onnxruntime-node`'s install script tries to download GPU (CUDA) binaries, and that
release file no longer exists. The app only runs on CPU and doesn't need them.

### 2026-12-01 18:11: Fix the build (`a4929d8`, "FIxed cloudflare build")
- New `.npmrc` with `onnxruntime-node-install-cuda=skip`, which applies to the root `npm clean-install`
  in Workers Builds. Confirmed npm passes it through to the install script.
- `Dockerfile`: copies `.npmrc` into the image and sets `ENV ONNXRUNTIME_NODE_INSTALL_CUDA=skip`, which
  keeps working after npm stops supporting the `.npmrc` key.
- A local Docker check got past the CUDA step but then failed on an unrelated TLS certificate error from
  the local network, so the full install was first confirmed in Workers Builds.

### 2026-12-01 18:11: Custom domain paused (`a2767fe`, "NO subdomain")
- `routes` commented out in `wrangler.jsonc`. Attaching the subdomain requires moving
  `shulchangavoah.com`'s DNS from GoDaddy to Cloudflare (nameserver change). That would affect the
  domain's other subdomains and email unless every DNS record is copied over first.
- `NEXT_PUBLIC_APP_URL` and `image_vars` still point at the subdomain. Until the domain moves, the app is
  only reachable at its `workers.dev` URL. This works, because the app's origin check also accepts the
  host the request arrived on.

### 2026-12-01 18:14: Build succeeds, deploy fails at the container step
- Workers Builds now installs dependencies and builds the Docker image successfully.
- The Worker code was uploaded (deployment at 18:14).
- The deploy command then failed. `wrangler containers list` and `containers images list` return
  *"Unauthorized: You do not have access to Cloudflare Containers. Deploying containers requires the
  Workers Paid plan."*
- The Cloudflare dashboard's Containers page also asks to upgrade, and the subscription doesn't show as
  active even though a payment receipt was emailed.

---

## Open issues

1. **Workers Paid not active on the deploy account (blocking).**
   - Check which email address got the receipt and which account ID it lists. The project deploys to
     the Touro student Cloudflare account.
   - If the receipt is for the same account: contact Cloudflare Support (Billing) with the receipt or
     invoice number and account ID. Don't buy it again.
   - If it's for a different account: either move the project there (add `account_id` to
     `wrangler.jsonc`, re-login wrangler, set the secrets again, reconnect GitHub) or ask Cloudflare to move
     or refund the subscription.
   - Once fixed, `npm run cf -- containers list` should return an empty list instead of "Unauthorized".
     Then retry the build.
2. **Custom subdomain.** To use `biography.shulchangavoah.com`: add the domain to Cloudflare, copy every
   GoDaddy DNS record (export the zone file and check A/CNAME/MX/TXT/DKIM by hand), set the copied records
   to "DNS only", turn off DNSSEC at GoDaddy, switch nameservers, then uncomment `routes`. If the domain
   stays at GoDaddy, change `NEXT_PUBLIC_APP_URL` and `image_vars` to the `workers.dev` URL instead.
3. **Seed the demo** after the first successful deploy: `npm run seed` locally (uses the Neon
   `DATABASE_URL` in `.env`). Use `npm run seed -- --skip-run` to index without Anthropic API calls.
4. **Check it's live:** `https://<worker URL>/api/health`. The first request after idle takes about 10–30 s
   while the container starts.

## Notes
- `jolly-sound-a145/` (untracked) looks like a Cloudflare Containers starter template created separately.
  It's not part of this app and shouldn't be committed.
- Spend controls: `GLOBAL_SERVER_KEY_RUNS_PER_DAY=50` caps runs on the server's Anthropic key. The
  container sleeps after 2 hours idle, and `max_instances: 1`.
