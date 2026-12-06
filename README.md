# CreditSignal.org

CreditSignal.org is a private-credit research workspace for studying how financial performance and management commentary change before a credit event. The public proof of concept covers Carvana and Beyond Meat from Q1 2021 through Q3 2026. The submitted two-company execution plan sets the release scope. The broader playbook supplies the scoring, evidence and evaluation methods.

## Run locally

Use Node.js 22.19 or later.

```powershell
npm ci
npm run dev
```

Open [the workspace](http://localhost:3000) or [the product page](http://localhost:3000/about). Both have persistent light and dark themes. The workspace opens with a bundled SEC snapshot, so the portfolio, historical views, evidence inspector, deterministic stress scenarios, backtest and exports work before a database is connected.

```powershell
npm test
npm run build
npm start
```

## Connect Supabase

1. Copy [.env.example](.env.example) to `.env.local`. Set `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and the server-only `SUPABASE_SERVICE_ROLE_KEY` from your Supabase project. The server key can be the project's secret key or its legacy service-role key.
2. Run [the migration](supabase/migrations/202612060001_research.sql) through Supabase migrations or the SQL Editor. It creates company-quarter records, public evidence, authorized researchers, private supplementary passages, evidence reviews, and model-run audit records.
3. Run `npm run data:seed` to populate the 46 company-quarter records and their source passages. The seed upserts public source data by primary key. Analyst passages and runs live in their own tables.
4. Create a confirmed email/password user in Supabase Auth and grant the user a researcher membership. Replace the example UUID in the statement below with that Auth user ID. Then restart Next.js and use **Research access** in the sidebar.

```sql
insert into public.researchers (user_id)
values ('00000000-0000-0000-0000-000000000000'::uuid)
on conflict do nothing;
```

The Next.js routes use server-managed authentication cookies. Public reads are limited to source records within their quarter cutoffs. Private records are isolated by researcher through row-level security. Analyst writes require an authenticated researcher and go through the server.

## Connect OpenRouter

Set the server-only `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` in `.env.local` or your host's environment settings. This workspace uses `nvidia/nemotron-3.5-super-vl:free` for public evidence. The free endpoint uses OpenRouter's free-model training policy. Packets containing private researcher passages or analyst-written focus text require an endpoint that supports no-training routing. [OpenRouter model](https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free).

With Supabase connected, sign in as a researcher and select **Run AI analysis** in **Management language**. The scenario page can also explain the results of its calculations.

For a local demonstration with the public SEC snapshot, set `LOCAL_PUBLIC_AI=true` and start the server on loopback with `npm run dev -- --hostname 127.0.0.1`. Snapshot analyses are available until the server restarts. Hosted deployments use the signed-in Supabase workflow.

Each Supabase run records the model, prompt version, completion time, frozen evidence IDs, input snapshot and SHA-256 hash. Management claims include an excerpt checked against the source. Evidence references must resolve to the submitted packet and, where required, its current-quarter communication layer. The provider receives management text and supplied metrics for the selected historical window.

## Research methods and coverage

- **Source ingestion.** The SEC importer uses original 10-Q and 10-K accession numbers for the observation period. It keeps the originally tagged values in USD and normalizes them to USD millions. Q4 flows use the annual filing less the prior nine-month original filing. Other year-to-date flows are converted to quarterly flows using the preceding filing. Both inputs remain in the audit trail. When Carvana lacks a tagged operating profit, the engine uses reported gross profit less SG&A. Reported debt follows the filing's available tagged components.
- **Cutoff.** The original filing date is the historical information cutoff. The app filters dated evidence and packs only the current quarter and up to four earlier quarters for OpenRouter. The backtest keeps later event records in a separate registry. The New York Fed rate uses an eligible, unrevised observation at least three calendar days before the cutoff.
- **Management.** The snapshot contains short MD&A samples and available earnings-release statements. It also includes prepared-remarks and Q&A samples for both Q4 2024 calls. Add dated and authorized historical excerpts in **Evidence library** or **Management language**. The snapshot's language scores are transparent keyword-based baselines. OpenRouter analysis keeps MD&A, release, prepared remarks, and Q&A distinct.
- **Scoring.** The dashboard uses a rules-based blend of financial, language, divergence, forecast, covenant, and external scores. Weights are redistributed over available inputs. Watch begins at 45 and Distressed at 70. OpenRouter assessments and confidence appear separately. Divergence compares claims with matching measurement bases and records consecutive contradictions. Missing evidence, unknown covenant actuals and unavailable ratios stay blank.
- **Guidance and covenants.** Beyond Meat's FY2024 guidance example shows the original and revised range midpoints and actual revenue when published. Debt notes and tagged maturity buckets appear where available. The $15 million Beyond Meat minimum liquidity covenant belongs to the later 2025 financing and is separate from the 2021–2024 predictions. Covenant headroom needs the disclosed calculation basis and a comparable actual. Historical covenant and forecast coverage remains incomplete.
- **Evaluation.** Watch-level scores are tested against registered future credit events over two or four quarters. The ledger reports false alarms, misses, precision, recall and lead time. Recovery and financing are separately labeled. Events are a small curated cohort, so results characterize the included cases. Independent human review, the Peloton expansion and the anonymized private-credit pilot are later phases. OpenRouter comparisons require completed historical runs.

Rebuild the snapshot with `npm run data:sec` after setting `SEC_USER_AGENT` to an organizational name and monitored email address. Downloads cache in `.cache/sec` and are excluded from version control. [SEC developer resources](https://www.sec.gov/about/developer-resources), [New York Fed EFFR](https://www.newyorkfed.org/markets/reference-rates/effr).

## Vercel and the domain

Import the repository as a Next.js project, configure the server environment variables, build with `npm run build`, and connect `creditsignal.org` in the hosting dashboard. Use the DNS records assigned by the host and set `APP_ORIGIN=https://creditsignal.org` once the domain serves the app over HTTPS. The bundled snapshot also supports a credentials-free preview. [Vercel custom domain setup](https://vercel.com/docs/domains/working-with-domains/add-a-domain).

## Artwork

Visual reference [Monet 100](https://100yearsmonet.com/). Public-domain paintings by Claude Monet [The Seine at Giverny](https://www.nga.gov/artworks/46655-seine-giverny), [Branch of the Seine near Giverny (Mist)](https://www.artic.edu/artworks/16564/branch-of-the-seine-near-giverny-mist), [Cliff Walk at Pourville](https://www.artic.edu/artworks/14620/cliff-walk-at-pourville), and [Stacks of Wheat (End of Summer)](https://www.artic.edu/artworks/64818/stacks-of-wheat-end-of-summer).
