<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Automated Applicant Screening System — contributor notes

Read this before changing the dashboard. Every rule below exists because breaking it
produced a real bug, not because it is tidy.

## What is in this repository, and what is not

| Part | Where |
|---|---|
| Review dashboard (Next.js) | this repository |
| Database schema, functions, RLS | `supabase/migrations/` |
| Email pipeline (n8n) | an n8n instance — imports and credentials in `n8n/README.md` |
| Architecture, end to end | `docs/applicant-screening-architecture.pdf` |
| Setup walkthrough | `setup/runbook.md` |

The dashboard **reads**; it never screens, re-scores or edits a screening result. The only
writer is the `store_application` Postgres function, called by the n8n workflow. Keep it
that way: two write paths would each have to re-implement the duplicate rule, and one of
them would get it wrong.

## Ground rules

1. **One writer.** Every inbound application goes through `store_application`. Do not add a
   second insert path, and do not let the dashboard create applications.
2. **Aggregate in SQL, not JavaScript.** The overview calls `dashboard_stats()` once
   instead of fetching rows and de-duplicating in Node. "Latest screening per application"
   is `distinct on (application_id) … order by created_at desc`.
3. **No mock data.** Every view renders real rows or a real empty/error state. A placeholder
   row is a bug report waiting to happen.
4. **Never expose the `service_role` key.** The browser talks to Supabase only through
   `NEXT_PUBLIC_*` with RLS enforced. The service key belongs in n8n and nowhere else.
5. **Files are streamed, never exposed.** The storage bucket is private. Downloads go
   through `/api/documents/[id]`, which is RLS-scoped. No signed URLs reach the browser.

## The schema is not guessable

Consult [`docs/database-schema.md`](docs/database-schema.md) before writing any query,
insert, type or aggregation. The traps:

| Table | Watch out for |
|---|---|
| `jobs` | `description` is NOT NULL. No `requirements`, no `salary_range`. `deleted_at` marks an archived posting. |
| `applicants` | `full_name`, **not** `name`. |
| `applications` | `status` is lowercase (`received`, `screened`, `pass`, `review`, `reject`, `error`). No `source` column. |
| `application_documents` | `storage_path` (**not** `file_path`), `extracted_text` (**not** `content_text`). |
| `screening_runs` | `reason` (**not** `explanation`). `decision` is UPPERCASE and case-sensitive. |

Every table also has `id`, `owner_id` (NOT NULL → `auth.users`) and `created_at`; `jobs`
also has `updated_at`.

Two unique indexes carry business rules — do not write code that contradicts them:

- `applicants_owner_email_unique` — `UNIQUE (owner_id, lower(email)) WHERE email IS NOT NULL
  AND email <> ''`. One applicant row per owner per email. **It is partial**: rows with a
  NULL or empty email are exempt, so a writer that omits the email mints a duplicate
  applicant on every run.
- `applications_applicant_job_unique` — `UNIQUE (applicant_id, job_id)`. The same email may
  apply to many jobs, but never twice to the same job.

## The write contract

`store_application` upserts the applicant, inserts the application (a no-op on a duplicate),
the screening run and the document rows, all in one transaction. Contract in
`docs/database-schema.md`.

Things a writer (the workflow, or anything you add later) must respect:

- Connect with the **`service_role`** key and set `owner_id` explicitly — RLS is
  owner-scoped and cannot infer it.
- `{ "created": false, "reason": "already_applied_to_this_job" }` is a **success**, not an
  error. The applicant already applied to that job and nothing was written. Do not retry.
- `screening_runs.decision` must be `PASS` / `REVIEW` / `REJECT`; `reason` is required.
- `application_documents.document_type` must be `resume` or `cover_letter`; the extracted
  body text goes in `extracted_text`.
- `application_documents.storage_path` is `{gmailMessageId}/{fileName}` — the same path the
  upload step used. One folder per inbound email, so identical filenames never collide.
- Uploaded objects have `owner` / `owner_id` = `NULL`, so storage policies key off
  `application_documents.owner_id`, not the object owner.
- `store_application` is the only `store_%` function. Older per-table RPCs were dropped.

## Jobs are archived, not deleted

`applications.job_id` is `uuid NOT NULL` with no cascade, so a job with history cannot be
hard-deleted without destroying screening records. Deleting a posting stamps
`jobs.deleted_at` and sets `status = 'closed'`:

- the job disappears from the jobs list (`.is('deleted_at', null)`);
- the email router ignores it (it only fetches `status = 'active'`);
- applications keep a valid `job_id`, so the title still resolves through the existing
  `jobs!inner(...)` join — **do not** add a title snapshot column;
- document text and screening results stay; the Download button is hidden and
  `/api/documents/[id]` returns **410** for a document whose job is archived;
- a job with **no** applications is still hard-deleted — the dialog says which one you get;
- archived job pages still render with an amber banner, but Edit is blocked and Delete is
  hidden.

`dashboard_stats()` excludes archived jobs (`total_jobs`, `by_job` filter
`deleted_at is null`). That fix is migration `0004`; a project created before it must apply
it.

## Code map

```
app/
  login/page.tsx                    # sign-in
  api/documents/[id]/route.ts       # RLS-scoped download of a stored original
  dashboard/                        # protected pages (layout, overview, jobs, applicants, settings)
components/
  auth/login-form.tsx
  dashboard/                        # sidebar, top bar, chart and table components
  jobs/job-form.tsx                 # create + edit (create when no `job` prop)
  jobs/delete-job-button.tsx        # archive-or-delete confirmation
  ui/                               # badge, cards, empty/error states, spinner
lib/
  dashboard/overview.ts             # getOverview() + getRecentApplications() — the overview's only data source
  supabase/client.ts                # browser client
  supabase/server.ts                # server client
  supabase/middleware.ts            # updateSession(), imported by proxy.ts
  types/database.ts                 # database types
  utils.ts                          # cn, formatDate, …
supabase/migrations/                # 0001 schema · 0002 functions · 0003 archive · 0004 stats
proxy.ts                            # session refresh + route protection (was middleware.ts)
```

## Local development

```bash
npm install
cp .env.example .env.local    # Supabase URL + publishable key
npm run dev                   # http://localhost:3000
```

Sign in at `/login`. There is no public signup: create users in Supabase Dashboard →
Authentication → Users.

```bash
npm run build     # production build
npm run lint      # eslint
npx tsc --noEmit  # typecheck
```

On Windows, PowerShell may block `npm.ps1` / `npx.ps1`; call the binaries through Node
instead (`node ./node_modules/typescript/bin/tsc --noEmit`).

## Auth and RLS

- Every `/dashboard/*` route is gated by `proxy.ts`, which refreshes the session and
  redirects anonymous visitors to `/login`.
- RLS is enabled on all five tables, owner-scoped (`owner_id = auth.uid()`). `jobs` also has
  a `SELECT` policy of `true` for authenticated users. There is no public access.
- Dashboard inserts take `owner_id` from `supabase.auth.getUser()`; non-session writers must
  set it themselves.
- The database types in `lib/types/database.ts` describe the live schema — regenerate or
  edit them deliberately, never by hand-guessing a column.

## Known issues

1. **Document type comes from the filename.** The n8n payload builder guesses
   `cover_letter` / `resume` / `unknown` from `name.includes('cover')`, which contradicts the
   screening prompt's own instruction to classify by content. A file named `Jane Doe.pdf`
   becomes `unknown`. Fix in the workflow: take the type from the model's JSON.
2. **Two sources of truth for one document row.** `document_type` comes from the filename
   guess, `extracted_text` comes from the extraction step. A disagreement is undetectable
   downstream.
3. **Orphans on duplicate submissions.** Files upload before `store_application` reports
   `already_applied_to_this_job`, so a rejected duplicate can leave an unreferenced object
   in storage.

## Attachments are converted by mime type

The sub-workflow switches on the attachment's `mimeType`, so PDFs and Word documents take
different paths:

| Mime type | Converted by |
|---|---|
| `application/pdf` | n8n's built-in `Extract from PDF` node - no credential, no external call |
| `application/msword` and `...wordprocessingml.document` | LlamaParse, one three-node pipeline per format |

That is why there are six LlamaParse nodes, and why its credential is only needed for Word
files. A PDF never reaches LlamaParse. An image, `.rtf` or `.odt` matches no branch, so it
contributes no text.

## Gotcha worth knowing before touching the workflow

An older version of the parent workflow's `Prepare Data` node declared a hardcoded `JOB_ID`
and set `job_id: JOB_ID`, which looked like it overrode the router. It did not: the object
it returned was built fresh from `item.*` fields, so the constant was dead weight the chain
did not depend on. The current export reads the routed job straight from the sub-workflow
node (`$('Convert Files and Get Job Description').first().json.job_id`). Read the graph, not
a single node — the routing value comes from the sub-workflow by name.

## Where the detail lives

- `docs/applicant-screening-architecture.pdf` — the system end to end, with diagrams.
- `docs/database-schema.md` — verified schema, constraints, policies, RPC contract.
- `docs/n8n-workflow.md` — nodes, routing guards, screening contract.
- `docs/setup.md` — developer setup.
- `setup/runbook.md` — the same setup as a click-by-click walkthrough.
- `README.md` — the project overview.
