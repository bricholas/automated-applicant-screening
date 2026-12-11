# Automated Applicant Screening System

An applicant screening pipeline for applications that arrive by **email**, and the
dashboard a recruiter uses to review them.

A Gmail-triggered n8n workflow extracts the attachments, routes each application to the
right job posting with an LLM, screens it against that job's description with an
LLM, and writes one atomic row-set to Postgres. This repository holds the **review dashboard**, the
database migrations, the workflow documentation, the setup guide and the architecture
notes.

> **Status:** prototype. It is not a production recruitment platform and has not been used
> on a live hiring pipeline. Several owners can share one Supabase project - every row is
> scoped by `owner_id` and RLS enforces it - but each pipeline instance is bound to one,
> because the owner id and the inbox live in the n8n workflow. The limitations are
> documented in the architecture PDF and under [Known issues](#known-issues).

---

## Start here

| I want to… | Go to |
|---|---|
| Run it from nothing | [`setup/runbook.md`](setup/runbook.md) - four phases: Supabase → LlamaParse → n8n → dashboard |
| Understand the design | [`docs/applicant-screening-architecture.pdf`](docs/applicant-screening-architecture.pdf) - 29 pages, all diagrams |
| See the exact schema | [`docs/database-schema.md`](docs/database-schema.md) — columns, constraints, RLS, RPC contract |
| Understand the pipeline | [`docs/n8n-workflow.md`](docs/n8n-workflow.md) and [`n8n/README.md`](n8n/README.md) |

The dashboard is **not deployed**. It runs locally on a Node server; it is deployable to
Vercel or any host that runs Next.js.

---

## The problem

Applications don't arrive through a form. They arrive as email: a subject line, a resume
PDF, sometimes a cover letter, and nothing structured.

Triaging that by hand means reading every document against the job description, deciding
pass / review / reject, and re-keying the applicant's name, email and phone into a tracker.
It is slow, inconsistent between reviewers, and the tracker drifts from the inbox.

This project automates the triage and keeps the recruiter's judgement for the final call:

| Before | After |
|---|---|
| Read every resume manually | Screening model scores each application 0–100 against the job |
| Re-type applicant details | Name, email, phone and links are extracted once, on arrival |
| Decide which job an email is for | Router agent matches the email to an active posting |
| Files scattered across an inbox | Documents stored privately, text extracted, downloadable per application |

---

## What it does

| Page | Purpose |
|---|---|
| `/login` | Email + password sign-in (Supabase Auth) |
| `/dashboard` | Overview: KPIs, 30-day trend, screening breakdown, job volume, recent applications |
| `/dashboard/jobs` | All job postings with application counts |
| `/dashboard/jobs/new` | Create a job posting |
| `/dashboard/jobs/[id]` | One job + the applications it received |
| `/dashboard/jobs/[id]/edit` | Edit a posting's title, department, location, type, description and status |
| `/dashboard/applicants` | Every application with its latest screening result |
| `/dashboard/applicants/[id]` | Full detail: extracted resume and cover-letter text, screening analysis, **Download** buttons for the stored originals |
| `/dashboard/settings` | Placeholder |

> **Deleting a job.** A posting that has applications is *archived*, not destroyed:
> `jobs.deleted_at` is stamped and its status becomes `closed`. Applications keep their
> screening results and extracted text, the job title still resolves through the foreign
> key, and the originals stop being downloadable. A posting with no applications is deleted
> outright.

---

## Architecture

```
                    ┌──────────────────────────── n8n ────────────────────────────┐
  Gmail ──trigger──►│ Organize attachments ──► private Storage bucket             │
                    │        │                                                    │
                    │        └──► extract text     ──► Job Routing Agent (LLM)    │
                    │                     │                    │                  │
                    │                     └────► LLM screening prompt             │
                    │                                    │                        │
                    │                                    ▼                        │
                    │                          store_application()  ──── one      │
                    │                                    │            transaction │
                    └────────────────────────────────────┼────────────────────────┘
                                                         ▼
                                              ┌─────────────────────┐
                                              │      Supabase       │
                                              │  Postgres + Auth    │
                                              │  RLS, private files │
                                              └──────────┬──────────┘
                                                         │ server-side reads
                                                         ▼
                                              ┌─────────────────────┐
                                              │ Next.js dashboard   │
                                              │  App Router, RSC    │
                                              └─────────────────────┘
```

The dashboard **reads** this data and never re-screens it. There is exactly one writer —
the `store_application` Postgres function — so the email pipeline and any future public
careers site obey the same rules.

### How a write works

`store_application` upserts the applicant, inserts the application, the screening run and
the document rows in a single transaction, and announces a duplicate instead of erroring:

```json
{ "created": true,  "reason": "created" }
{ "created": false, "reason": "already_applied_to_this_job" }
```

`created: false` is a **success**, not a failure. It means the person had already applied
to that job.

### The duplicate rule

> Same email may apply to many jobs — but never twice to the same job.

This is enforced by **database unique indexes**, not by application code:

- `applicants_owner_email_unique` — one applicant row per owner per email
- `applications_applicant_job_unique` — one application per (applicant, job)

Because the rule lives in the schema, every writer obeys it automatically, including ones
that don't exist yet. Any writer that bypasses `store_application` is still blocked by the
index — but may leave orphaned rows behind. Call the RPC.

---

## Hard problems worth reading about

### 1. The router was right; the workflow threw the answer away

The Job Routing Agent matched an email to "Data Analyst" and returned the real job UUID.
The application still landed on the wrong job. The cause was in the next node: the parent
workflow's `Prepare Data` declared a hardcoded `JOB_ID` and **rebuilt its output object
from `item.*` fields**, so the routed id was silently dropped.

The lesson wasn't "read the node". It was "read the graph". A single node looked like the
bug and wasn't; the discarded value only becomes visible when you follow what each node
actually emits. The fix reads the routed job directly from the sub-workflow node by name.

The follow-on lesson: an LLM that returns nine screening fields cannot also carry a job id.
Routing had to be read from the workflow, not from the model's JSON.

### 2. Duplicate protection as a constraint, not a check

The obvious implementation is "query, then insert if absent" — a race between two writers,
and a rule that has to be re-implemented by every new entry point. Moving it into two
unique indexes means the database enforces it, and the worst case degrades to an error
instead of a duplicate applicant.

### 3. Deleting a job without deleting its history

`applications.job_id` is `NOT NULL` with no cascade, which made "delete this job" collide
with "keep the screening history". The product answer was an archive: stamp
`jobs.deleted_at`, close the posting, hide it from the jobs list and the email router, keep
the applications and their extracted text, and stop serving the original files. A job with
no applications still deletes for real — the confirmation dialog says which one you're
getting.

### 4. One atomic writer instead of a chain of inserts

The first version inserted applicant → application → screening run → documents as separate
calls. A failure halfway left half an application: a person with no screening, or a
screening with no documents. `store_application` is one transaction, so a write either
happens completely or not at all.

### 5. Next.js 16 moved the furniture

Two conventions differ from most examples and both matter here:

- **`middleware.ts` is deprecated and renamed `proxy.ts`.** The root `proxy.ts` is the auth
  gate.
- **Framework signals must not be swallowed by `try/catch`.** `cookies()` throws
  `DYNAMIC_SERVER_USAGE` during the static render pass. Every server-side fetcher calls
  `unstable_rethrow(error)` before logging, or routes log fake errors and misreport real
  failures.

---

## Stack

- **Next.js 16** (App Router) with TypeScript in strict mode
- **Tailwind CSS 4**
- **Supabase** — Postgres, Auth, and a private Storage bucket
- **recharts** for charts, **lucide-react** for icons, **date-fns** for dates
- **n8n + an LLM API** for the inbound pipeline (Google Gemini in the reference workflow)

---

## Architecture rules

These exist because breaking them caused real bugs. Longer notes in [`AGENTS.md`](AGENTS.md).

1. **One writer.** Everything inbound goes through `store_application`.
2. **Aggregate in SQL, not JavaScript.** The overview calls `dashboard_stats()` once
   instead of pulling rows into Node. "Latest screening per application" is
   `distinct on (application_id) … order by created_at desc`.
3. **No mock data.** Every view renders real rows or a real empty/error state.
4. **Never leak the `service_role` key.** It belongs on the server only. The browser talks
   to Supabase exclusively through `NEXT_PUBLIC_*` with RLS enforced.
5. **Files are streamed, never exposed.** The `applicant-documents` bucket is private;
   downloads proxy through `/api/documents/[id]`, which is RLS-scoped. No signed URLs reach
   the browser.

---

## Running it

The full from-scratch path is [`setup/runbook.md`](setup/runbook.md). The short version:

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev
```

Then sign in at http://localhost:3000/login.

**There is no public signup.** Create recruiter users in
Supabase Dashboard → Authentication → Users → *Add user*.

### Other commands

```bash
npm run build     # production build
npm run lint      # eslint
npx tsc --noEmit  # typecheck
```

> **Windows note:** PowerShell blocks `npm.ps1` / `npx.ps1` on some machines. If so, invoke
> the binaries through Node directly:
> `node ./node_modules/typescript/bin/tsc --noEmit`

---

## Data model

Five tables, all owner-scoped and RLS-protected. Every table carries `id`, `owner_id`
(→ `auth.users`, NOT NULL) and `created_at`.

```
jobs ──< applications >── applicants
              │
              ├──< application_documents   (files in private storage)
              └──< screening_runs          (one per screening; latest wins)
```

A few column names are easy to get wrong. **Consult
[`docs/database-schema.md`](docs/database-schema.md) before writing any query** — never
guess.

| Table | Watch out for |
|---|---|
| `jobs` | `description` is NOT NULL. No `requirements`, no `salary_range`. `deleted_at` marks an archived posting. |
| `applicants` | It's `full_name`, **not** `name`. |
| `applications` | `status` is lowercase (`received`, `screened`, …). No `source` column. |
| `application_documents` | `storage_path` (**not** `file_path`), `extracted_text` (**not** `content_text`). |
| `screening_runs` | `reason` (**not** `explanation`). `decision` is UPPERCASE and case-sensitive. |

---

## Security model

- All `/dashboard/*` routes are gated by `proxy.ts`, which refreshes the session and
  redirects anonymous visitors to `/login`.
- RLS is enabled on all five tables with owner-scoped policies (`owner_id = auth.uid()`).
  Public access is **not** enabled on any table.
- Non-session writers (n8n) authenticate with the `service_role` key and set `owner_id`
  explicitly — server-side only.
- The `applicant-documents` bucket is private; objects are streamed through an RLS-scoped
  route.
- No key of any kind is committed. `.env.local` is ignored; `.env.example` documents the
  two variables the app needs.

---

## Roadmap

- [ ] **Public careers site** — browse jobs, submit an application. Must write through
      `store_application` so duplicate protection keeps applying.
- [ ] **Settings page** — currently a placeholder.
- [ ] Email notifications
- [ ] Search and filtering
- [ ] Bulk actions and applicant status workflow
- [ ] Interview scheduling

### Known issues

- **Document classification by filename.** The n8n payload builder infers `document_type`
  from the filename (`name.includes('cover')`), which contradicts the screening prompt's
  own instruction to classify by content. A file named `Jane Doe.pdf` yields `unknown`.
- **Fractional daily counts.** The 30-day trend buckets by UTC date; submissions near
  midnight may land on a day you don't expect.
- **Orphans on duplicate submissions.** Files upload before the duplicate check runs, so a
  rejected duplicate can leave an unreferenced object in storage. Harmless, but it accrues.

---

## Repository map

| Path | Contents |
|---|---|
| `app/dashboard/` | Pages (React Server Components), one folder per route |
| `components/` | UI, auth, jobs and dashboard components |
| `lib/` | Supabase clients, database types, dashboard queries |
| `supabase/migrations/` | Schema, functions and the archive migration — run in order |
| `n8n/` | Workflow import order, credentials, publishing checklist |
| `setup/` | Step-by-step setup guide |
| `docs/applicant-screening-architecture.pdf` | The architecture, end to end, with diagrams |
| `docs/user-guide.md` | How a recruiter uses the dashboard |
| `docs/setup.md` | Developer-oriented setup: database, auth, environment, n8n |
| `docs/n8n-workflow.md` | How the email pipeline routes and screens applications |
| `docs/database-schema.md` | Verified schema: columns, constraints, indexes, RLS, RPC contract |
| `AGENTS.md` | Conventions and invariants for anyone changing this repo |

---

## Colour palette

| Role | Hex |
|---|---|
| Background | `#17191A` |
| Panels | `#202223` |
| Secondary surfaces | `#27292A` |
| Borders | `#353839` |
| Primary text | `#F1F2EF` |
| Secondary text | `#A3A6A3` |
| Lime accent (CTA, PASS) | `#D9FF63` |
| Violet accent | `#A795FF` |
