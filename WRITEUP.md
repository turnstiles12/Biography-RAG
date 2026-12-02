# Grounded Biographer: write-up

**Live site:** not live yet. It is deployed to Cloudflare (Worker + Container), but the container step is
blocked until the Workers Paid plan activates on the account (see [logs.md](logs.md)). The domain will be
`biography.shulchangavoah.com`. Locally it runs with `docker compose up`.
**Repo:** https://github.com/turnstiles12/Biography-RAG
**The story the app generated:** [samples/franklin/story.md](samples/franklin/story.md)
**Full run log:** [samples/franklin/log.json](samples/franklin/log.json) (every query, prompt, raw response and audit verdict)
**Canary test:** [samples/franklin/canary.md](samples/franklin/canary.md)
**Deployment log:** [logs.md](logs.md)

## What I built

A web app where you create a workspace for one person, upload pages about them (.txt, .md, .html or .pdf),
and press **Run**. The pages are split into ~500-token chunks, embedded, and stored in Postgres with pgvector.
The app then runs 20 fixed biographical questions against that workspace and writes a story only from the
retrieved snippets. Every sentence ends with `[chunk_id]` citations (for example `doc03_p102_c000` = document
3, page 102, chunk 0). Clicking a citation opens the source file, the page and the raw chunk, along with
that sentence's audit verdict.

The workspace has four tabs: **Documents**, **Story**, **20 Queries & Audit Log** (every query with its
retrieved chunks, similarity scores, exact prompts and raw model output), and **Canary Lab** (ask a question
the sources shouldn't be able to answer). Every run downloads as one JSON audit file. Workspaces are shared by
an unguessable link. Nothing in the code is specific to Franklin.

## How "only from the snippets" is enforced

I treated it as a chain of gates, so a fact has to get past several independent checks before it reaches
the story:

1. **Hybrid retrieval, scoped to the workspace.** For each question: exact cosine KNN over that workspace's
   chunks (top 30), plus Postgres full-text search on the question's content words, merged by reciprocal-rank
   fusion. The person's own name is removed from the keyword search because it matches everything. Every
   query has `WHERE workspace_id = $1`, so visitors never see each other's documents.
2. **Gate 1: similarity threshold.** Only chunks with cosine similarity ≥ 0.5 survive, top 6. If none
   survive, the answer is `not in the sources` and the LLM is never called. The best rejected chunks are
   still logged so the threshold can be tuned.
3. **Gate 2: model abstention.** The extraction prompt allows exactly two kinds of output: cited bullet
   points, or the exact string `not in the sources`.
4. **Gate 3: citation validation.** Every bullet must cite at least one chunk retrieved *for that question*.
   Uncited bullets and bullets citing other ids are dropped and logged. If nothing survives, the question
   abstains.
5. **Story weaving.** The story model receives only the surviving findings plus the chunks they cite, and a
   prompt forbidding any fact, name, date, quotation or characterization not in the chunks, "even famous,
   well-known facts". Questions that abstained are left out silently.
6. **Audit.** The story is split into sentences. Each must cite retrieved chunk ids (`MISSING_CITATION`,
   `INVALID_CITATION`). An LLM judge, using a strict JSON schema, compares each sentence with the raw text of
   the chunks it cites, and anything unsupported becomes `POTENTIAL_TRAINING_DATA_LEAKAGE`, listing the
   unsupported words. A deterministic check also lists numbers and proper nouns that appear in a sentence
   but nowhere in its cited text.

## The Franklin run, and what the audit found

One full run on the demo corpus (Dec 1, 2026, Claude Opus 5.5, 2 min 15 s):

| | |
|---|---|
| Questions answered | **20 / 20** (none abstained) |
| Story | 16 paragraphs, ~2,200 words, **119 sentences** |
| Verified by the judge | **99** (83%) |
| `MISSING_CITATION` | **15** |
| `POTENTIAL_TRAINING_DATA_LEAKAGE` | **5** |
| `INVALID_CITATION` | 0 |
| Kept-chunk similarity across all 20 questions | 0.50 to 0.77 |

The audit flags are the interesting part, so I read every flagged sentence against the prompts in the log:

- **The 15 missing citations are mostly dropped citations, not invented facts.** Examples: "He kept a house
  in Craven Street", "In Philadelphia he famously walked up Market Street with a loaf under each arm", "He
  established the American Philosophical Society…". In each case the key details *are* in the evidence chunks
  the story model was given; it just didn't put a citation on that sentence. Even so, the audit correctly
  refuses to call them verified, because an uncited sentence can't be traced. "Famously" is also exactly the
  kind of characterization the prompt forbids.
- **3 of the 15 are artifacts of my sentence splitter.** A tavern anecdote quotes Franklin across three
  sentences ("My name is Benjamin Franklin. I am a printer by trade. …") with the citation after the closing
  quote, so the first two fragments look uncited.
- **4 of the 5 leakage flags are false positives caused by the audit design.** "Morse calls it…", "Fisher
  describes…", "One biographer, Weems, writes…". The story model sees each chunk's source file name
  (`02_Morse_Benjamin_Franklin_1889.txt`), so naming the biographer is grounded. The judge only sees the chunk
  text, which never names its author, so it flags the attribution.
- **1 leakage flag is real:** *"Deborah 'proved a good and faithful helpmate'"* cites `doc03_p102_c000`, which
  never says "Deborah". The name does appear in other evidence chunks, so this is a citation pointing at
  the wrong chunk rather than a fact from memory. The judge was right to flag it either way.

**What I'd change next:** reject or regenerate uncited sentences before the story is saved, instead of only
flagging them afterwards; pass the source file name to the judge; and make the sentence splitter treat a
quotation followed by a citation as one unit.

## Canary test

Three facts that are true about Franklin but intentionally absent. They all date from after the books were
written, and the seed script also deletes any paragraph mentioning them before indexing:

| Question | True answer | Result |
|---|---|---|
| Since what year has his portrait been on the U.S. $100 bill? | 1914 | `not in the sources`: **PASS** |
| What 2022 PBS documentary did Ken Burns make about him? | *Benjamin Franklin* | `not in the sources`: **PASS** |
| Which Delaware River bridge, opened in 1926, is named after him? | Benjamin Franklin Bridge | `not in the sources`: **PASS** |

The $100-bill question is deliberately hard, because the corpus has a lot of material about Franklin and
paper currency. One honest finding: **the similarity gate did not stop any canary.** Their top
similarities (0.53 to 0.63) fall inside the range of real questions (0.50 to 0.77), so six chunks reached
the model each time. Every PASS came from Gate 2, the model refusing to answer. A similarity threshold alone
can't separate "on topic" from "contains the answer"; the extraction prompt is what does that.

## Corpus

Five public-domain Franklin books from Project Gutenberg, downloaded and indexed by
`scripts/fetch_and_seed_franklin.ts`:

| # | Book | Pages |
|---|---|---|
| 1 | *Autobiography of Benjamin Franklin* | 268 |
| 2 | John T. Morse Jr., *Benjamin Franklin* (1889) | 413 |
| 3 | Sydney George Fisher, *The True Benjamin Franklin* (1899) | 358 |
| 4 | Mason Locke Weems, *The Life of Benjamin Franklin* | 327 |
| 5 | Samuel G. Goodrich, *The Life of Benjamin Franklin* | 130 |

That's **1,496 pages** (~330 words per page, ~2.5 million characters) and **1,440 chunks**. Older books make
good canaries, because anything after about 1900 can't be in them.

## Stack and cost

- **Next.js 15** (App Router, standalone Node server) in Docker; **Postgres 16 + pgvector** (Neon in
  production).
- **Embeddings run locally**: `bge-small-en-v1.5` via ONNX on the server CPU, 384 dimensions. Embeddings cost
  no money, and abusive uploads cost CPU time, not API credit. Indexing the 1,496-page corpus took about 3½
  minutes on a laptop CPU.
- **Claude Opus 5.5** for extraction (low effort), story writing (medium) and judging (medium), with
  server-side refusal fallback.
- One full run used about **245k input tokens and 27k output tokens**: extraction ~99k/9k, story ~51k/8k,
  judge ~94k/10k.
- **Public-site protection:**
  - **Keys:** the server key never reaches the browser. Visitors can bring their own Anthropic key
    (BYOK); it's held in memory for that request only and never stored or logged.
  - **Per-IP rate limits** (Postgres counters, so they hold across instances): 3 runs/day (30 with
    BYOK), 10 uploads/hour, 10 workspaces/day, 15 canaries/hour.
  - **Global cap:** 50 server-key runs per day.
  - **Upload caps:** 20 MB per file, 60 MB per request, 3,000 pages per workspace. Files are checked by
    content as well as extension.
  - **Ownership:** only the browser that created a workspace (httpOnly owner cookie) can upload or delete.
    The Franklin demo is read-only, and idle workspaces are deleted after 30 days.

## Deployment

The app needs a long-running process (CPU embeddings, multi-minute background runs), so it can't run as a
plain serverless function. I deployed it as a **Cloudflare Container** behind a small **Worker**
(`worker/index.ts`) that forwards requests and passes the visitor's real IP to the rate limiter. The database
is on **Neon**, and GitHub pushes deploy automatically through Workers Builds. Along the way:

- **Fixed a build failure:** `onnxruntime-node` tried to download GPU binaries that 404. The app only uses
  the CPU, so `.npmrc` and the Dockerfile now skip that download.
- **Paused the custom subdomain:** pointing it at the Worker means moving the whole domain's DNS off GoDaddy,
  which would affect its other subdomains.
- **Blocked on billing:** the container step is refused until Cloudflare activates the Workers Paid plan on
  the account.

The full timeline is in [logs.md](logs.md).

## How I worked

<!-- TODO (Mason): replace this paragraph with how you actually planned and built the app. -->
I wrote the design first (gates, schema, audit format), then built the pipeline, UI and seed script.
Deployment was done with Claude Code as an assistant: it diagnosed the build failure, set up the Worker and
container config, and helped me review the run log for this write-up.
