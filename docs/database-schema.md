# ATS Database Schema Reference

**Source**: Live Supabase project `<project-ref>`, read via `information_schema`,
`pg_constraint`, `pg_policies`, and Supabase generated TypeScript types.
**Last Updated**: 2026-10-19

> This file is the single source of truth for the live database. It was regenerated
> from the actual database — earlier versions contained stale/inferred columns
> (`requirements`, `salary_range`, `source`, `content_text`, `file_path`,
> `explanation`) that **do not exist**.

## ⚠️ CRITICAL: ALWAYS CONSULT THIS FILE

Before writing or modifying:
- Supabase queries
- Database types
- Form submissions
- Foreign-key joins
- Analytics aggregations
- Insert/update payloads

**Never guess column names or relationships. Verify against this reference.**

---

## Ownership model

- **Every table has `owner_id uuid NOT NULL` → `auth.users(id) ON DELETE CASCADE`.**
- All RLS policies are **owner-scoped**: a row is visible/writable only when
  `owner_id = auth.uid()`.
- Because of this, **any writer that is not an authenticated dashboard session
  (e.g. n8n) must use the `service_role` key and set `owner_id` explicitly** —
  otherwise RLS rejects the row and `owner_id` violates NOT NULL.

---

## Tables

### 1. jobs

| Column | Type | Null | Default / Constraint |
|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` (PK) |
| `owner_id` | uuid | NO | FK → `auth.users(id)` ON DELETE CASCADE |
| `title` | text | NO | |
| `department` | text | YES | |
| `description` | text | **NO** | required |
| `status` | text | NO | `'active'` — CHECK: `active`, `paused`, `draft`, `closed` |
| `created_at` | timestamptz | NO | `now()` |
| `updated_at` | timestamptz | NO | `now()`; bumped by the `jobs_set_updated_at` trigger |
| `location` | text | YES | |
| `employment_type` | text | YES | |
| `deleted_at` | timestamptz | YES | soft-delete marker; non-null = archived |

❌ **does NOT exist**: `requirements`, `salary_range`.

> **Archiving.** A job with applications cannot be hard-deleted
> (`applications.job_id` is `NOT NULL`, no cascade). Deleting it from the dashboard
> stamps `deleted_at` and sets `status = 'closed'` instead. The row stays so that
> applications keep resolving their `job_id` → title through the existing join.
> Archived jobs are excluded from the Jobs list and from the email router, but their
> detail page still renders with an archived banner. Jobs with no applications are
> hard-deleted. Migration: `supabase/migrations/0003_archive_jobs.sql`.

---

### 2. applicants

| Column | Type | Null | Default / Constraint |
|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` (PK) |
| `owner_id` | uuid | NO | FK → `auth.users(id)` ON DELETE CASCADE |
| `full_name` | text | YES | ⚠️ **not `name`** |
| `email` | text | YES | ⚠️ covered by the **partial UNIQUE index** `applicants_owner_email_unique` |
| `phone` | text | YES | |
| `created_at` | timestamptz | NO | `now()` |
| `portfolio_url` | text | YES | shown on the applicant detail page |

---

### 3. applications

| Column | Type | Null | Default / Constraint |
|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` (PK) |
| `owner_id` | uuid | NO | FK → `auth.users(id)` ON DELETE CASCADE |
| `job_id` | uuid | NO | FK → `jobs(id)` |
| `applicant_id` | uuid | NO | FK → `applicants(id)` |
| `status` | text | NO | `'received'` — CHECK: `received`, `screened`, `pass`, `review`, `reject`, `error` |
| `created_at` | timestamptz | NO | `now()` |

❌ **does NOT exist**: `source`, `gmail_message_id`, `gmail_thread_id`,
`email_subject`, `sender_email`, `received_at`.

⚠️ **UNIQUE** on `(applicant_id, job_id)` via `applications_applicant_job_unique` —
an applicant may apply to many jobs, but **never twice to the same job**. See
[Unique constraints & indexes](#unique-constraints--indexes).

**Relationship joins**:
```typescript
applicants!inner(full_name, email, phone)
jobs!inner(id, title, department)
```

---

### 3.1 application_documents

| Column | Type | Null | Default / Constraint |
|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` (PK) |
| `owner_id` | uuid | NO | FK → `auth.users(id)` ON DELETE CASCADE |
| `application_id` | uuid | NO | FK → `applications(id)` ON DELETE CASCADE |
| `file_name` | text | **NO** | required |
| `mime_type` | text | YES | |
| `document_type` | text | NO | `'unknown'` — CHECK: `resume`, `cover_letter`, `other`, `unknown` |
| `storage_bucket` | text | NO | `'applicant-documents'` |
| `storage_path` | text | YES | (path inside the bucket, optional) |
| `extracted_text` | text | YES | ⚠️ **not `content_text`** — this is what the dashboard renders |
| `created_at` | timestamptz | NO | `now()` |

> The dashboard finds the resume / cover letter by checking `document_type`
> contains `resume` / `cover` — so writers **must** use `resume` or `cover_letter`.

❌ **does NOT exist**: `file_path` (use `storage_path`), `content_text` (use `extracted_text`).

---

### 3. screening_runs

| Column | Type | Null | Default / Constraint |
|---|---|---|---|
| `id` | uuid | NO | `gen_random_uuid()` (PK) |
| `owner_id` | uuid | NO | FK → `auth.users(id)` ON DELETE CASCADE |
| `application_id` | uuid | NO | FK → `applications(id)` ON DELETE CASCADE |
| `score` | smallint | **NO** | CHECK: `0 <= score <= 100` |
| `decision` | text | NO | CHECK: `PASS`, `REVIEW`, `REJECT` |
| `matched_requirements` | jsonb | NO | `'[]'` |
| `missing_requirements` | jsonb | NO | `'[]'` |
| `reason` | text | **NO** | ⚠️ **not `explanation`** |
| `created_at` | timestamptz | NO | `now()` |

Multiple screening runs may exist per application; the dashboard shows the newest
by `created_at DESC`.

❌ **does NOT exist**: `explanation`, `model_name`.

---

## Relationship Diagram

```
auth.users (id)
   │ owner_id (all tables)
   ▼
jobs (id, owner_id, title, department, description, status,
      location, employment_type, created_at, updated_at)
    │ 1:many (job_id)
applications (id, owner_id, job_id, applicant_id, status, created_at)
    ↑ (applicant_id)
applicants (id, owner_id, full_name, email, phone, portfolio_url, created_at)
    │
    ├─→ application_documents (id, owner_id, application_id, file_name,
    │                          mime_type, document_type, storage_bucket,
    │                          storage_path, extracted_text, created_at)
    └─→ screening_runs (id, owner_id, application_id, score, decision,
                        matched_requirements, missing_requirements, reason, created_at)
```

---

## Common Query Patterns

### Applications with applicant + job
```typescript
const { data } = await supabase
  .from('applications')
  .select(`
    id,
    created_at,
    status,
    applicants!inner(full_name, email),
    jobs!inner(id, title)
  `)
  .order('created_at', { ascending: false })
```

### Application detail (single)
```typescript
.from('applications')
.select(`
  id, created_at, status,
  applicants!inner(full_name, email, phone, portfolio_url),
  jobs!inner(id, title, department)
`)
.eq('id', id)
.single()
```

### Latest screening result per application
```typescript
const { data: screenings } = await supabase
  .from('screening_runs')
  .select('application_id, decision, score, created_at')
  .in('application_id', applicationIds)   // guard against empty arrays
  .order('created_at', { ascending: false })

const latest = new Map<string, { decision: string; score: number | null }>()
screenings?.forEach((run) => {
  if (!latest.has(run.application_id)) {
    latest.set(run.application_id, { decision: run.decision, score: run.score })
  }
})
```

---

## Create Job form → columns

| Form field | Column | Notes |
|---|---|---|
| Job Title | `title` | required |
| Department | `department` | optional |
| Location | `location` | optional |
| Employment Type | `employment_type` | optional (Full-time / Part-time / Contract / Internship) |
| Status | `status` | `active` by default; also `paused` / `draft` / `closed` (`jobs_status_check`) |

> **Convention:** `employment_type` has no CHECK constraint, so the database accepts any
> string. The UI (`components/jobs/job-form.tsx`) writes exactly `Full-time`, `Part-time`,
> `Contract`, or `Internship` — capitalised and hyphenated. Any seed or script must use
> those same four spellings, or the value renders inconsistently in the dashboard.
| Job Description | `description` | **required** (NOT NULL) |
| Status | `status` | default `active` |

The insert also sets **`owner_id: user.id`** from `supabase.auth.getUser()`
(required by the NOT NULL constraint and the RLS `WITH CHECK`).

---

## Unique constraints & indexes (verified live)

| Table | Index | Definition |
|---|---|---|
| applicants | `applicants_owner_email_unique` | `UNIQUE (owner_id, lower(email)) WHERE email IS NOT NULL AND email <> ''` |
| applications | `applications_applicant_job_unique` | `UNIQUE (applicant_id, job_id)` |

Together they enforce the two business rules:

1. **One applicant row per owner per email.** An applicant who applies to a second
   job reuses their existing `applicants` row (matched on `lower(email)`).
2. **One application per applicant per job.** *Same email may apply to many jobs,
   but never twice to the same job.* The second insert is rejected by the
   **database**, not by application code — so n8n and any future public careers
   site obey the same rule automatically.

> ⚠️ **The email index is PARTIAL.** Rows with `email IS NULL` or `email = ''` are
> **exempt from uniqueness**. A writer that omits the email therefore silently mints
> a *brand-new* applicant on every run, and that applicant is not covered by rule 2
> either — duplicates sail straight through. This exact failure produced a NULL
> applicant and a doubled application set.
>
> **✅ Closed.** `applicants_email_required` now outlaws missing emails, and
> `store_application` raises an exception if one is absent. Both writers and the
> database now agree. *Always supply an email.*

## CHECK constraints (verified live)

Beyond the two unique indexes, the database validates its own enum-ish columns.
**Every writer must satisfy these or the row is rejected:**

| Table | Constraint | Allowed values |
|---|---|---|
| `applicants` | `applicants_email_required` | `email IS NOT NULL AND email <> ''` |
| `jobs` | `jobs_status_check` | `active`, `paused`, `draft`, `closed` |
| `applications` | `applications_status_check` | `received`, `screened`, `pass`, `review`, `reject`, `error` |
| `application_documents` | `application_documents_document_type_check` | `resume`, `cover_letter`, `other`, `unknown` |
| `screening_runs` | `screening_runs_decision_check` | `PASS`, `REVIEW`, `REJECT` — **uppercase** |
| `screening_runs` | `screening_runs_score_check` | `score >= 0 AND score <= 100` |

> ⚠️ `screening_runs.decision` is **case-sensitive**: `'review'` is rejected,
> `'REVIEW'` is not. `Prepare Data` uppercases it (`String(item.decision).toUpperCase()`)
> — don't remove that.
>
> ⚠️ `applications.status` uses **lowercase** (`'screened'`), while
> `screening_runs.decision` uses **uppercase**. Easy to mix up.

---

## Storage

- Bucket: **`applicant-documents`**, `public = false`.
- **Object path**: `{gmailMessageId}/{fileName}` — one folder per inbound email, so
  two applicants who both attach `Resume.pdf` can never overwrite each other.
  n8n computes the folder once (in `Organize Cover Letter and Resume` →
  `storageFolder`) and reuses it for both the upload and
  `application_documents.storage_path`.
- n8n uploads with the **`service_role`** key, so `storage.objects.owner` and
  `owner_id` are **`NULL`**. Never write a storage policy that depends on them.
- The dashboard reads originals through a **server route**
  (`app/api/documents/[id]/route.ts`) — the bucket is never made public and no
  signed URLs are handed to the browser.

Storage RLS policies (`storage.objects`) — verified live:

| Policy | Command | Roles | Keyed off |
|---|---|---|---|
| `read own linked applicant documents` | `SELECT` | `authenticated` | `application_documents.owner_id` |

```sql
-- shape of the policy
bucket_id = 'applicant-documents'
and exists (
  select 1 from public.application_documents d
  where d.owner_id = auth.uid()
    and d.storage_bucket = storage.objects.bucket_id
    and d.storage_path  = storage.objects.name
)
```

The policy deliberately ignores the object's owner (which is `NULL`) and instead
checks whether the signed-in recruiter owns a document row pointing at that object.

---

## RLS policies (verified live)

RLS is **enabled on all 5 tables**.

| Table | Policy | Command | Role | Expression |
|---|---|---|---|---|
| applicants | `applicants_owner_access` | ALL | authenticated | `owner_id = auth.uid()` |
| applications | `applications_owner_access` | ALL | authenticated | `owner_id = auth.uid()` |
| application_documents | `documents_owner_access` | ALL | authenticated | `owner_id = auth.uid()` |
| screening_runs | `screening_runs_owner_access` | ALL | authenticated | `owner_id = auth.uid()` |
| jobs | `jobs_owner_access` | ALL | authenticated | `owner_id = auth.uid()` |
| jobs | `Authenticated users can read all jobs` | SELECT | authenticated | `true` |
| jobs | `Authenticated users can insert own jobs` | INSERT | authenticated | WITH CHECK `auth.uid() = owner_id` |
| jobs | `Users can update their own jobs` | UPDATE | authenticated | `auth.uid() = owner_id` |
| jobs | `Users can delete their own jobs` | DELETE | authenticated | `auth.uid() = owner_id` |

Every policy is scoped **`to authenticated`**, so `anon` has no policy at all and
therefore no access - not even a policy that evaluates to false.

Practical effect: an authenticated recruiter sees only rows they own (jobs are
additionally readable by any authenticated user).

> ⚠ **`Authenticated users can read all jobs` is also why project signup must stay
> off.** Signup is enabled by default in Supabase: anyone who confirms an email becomes
> `authenticated` and can read every job row. Turn it off under Authentication -> Providers
> -> Email. RLS protects the applicants and applications, not the postings.

---

## Triggers

One non-internal trigger exists (`public.jobs_set_updated_at`): `BEFORE UPDATE` on
`jobs`, running `public.set_updated_at()`, which sets `updated_at = now()`.

Both writers already send `updated_at` explicitly (the edit form and the archive
action), so the trigger is a safety net for anything else that updates a row. A
schema built without it still works, but its `updated_at` stops tracking edits.

---

## n8n integration (the write path)

The n8n workflow is the **only writer**. Dashboard changes must not break it.

```
Gmail Trigger (maxResults = 1)
  └─► Organize Cover Letter and Resume          # splits attachments, computes storageFolder
        ├─► Upload Files to Bucket              # PUT {storageFolder}/{fileName} → applicant-documents
        └─► Convert Files and Get Job Description (sub-workflow)
              → Basic LLM Chain (any model)     # screens the applicant
              → Text to Json                    # parses the model output
              → Prepare Data                    # normalises fields
              → Build Store Payload             # shapes the RPC arguments
              → Store Application (RPC)         # ONE HTTP call
```

The retired nodes — `Store Applicant`, `Store Application`, `Store Screening Run`,
`Build Document Rows`, `Store Document` — are **superseded by the RPC** and must
have **no input** on the canvas. They existed because a plain `Create Row` node
cannot upsert and cannot be atomic; the RPC removes that limitation.

Writers must set `owner_id` on every row and connect with the **`service_role`**
key (RLS is owner-scoped).

---

### `store_application` RPC

```sql
public.store_application(
  p_owner_id   uuid,
  p_job_id     uuid,
  p_applicant  jsonb,    -- { full_name, email, phone, portfolio_url }
  p_screening  jsonb,    -- { score, decision, matched_requirements, missing_requirements, reason }
  p_documents  jsonb,    -- [ { file_name, mime_type, document_type, storage_bucket, storage_path, extracted_text } ]
  p_status     text default 'screened'
) returns jsonb
```

Called over PostgREST:

```http
POST https://<project-ref>.supabase.co/rest/v1/rpc/store_application
apikey: <service_role key>
Content-Type: application/json

{ "p_owner_id": "…", "p_job_id": "…", "p_status": "screened",
  "p_applicant": { … }, "p_screening": { … }, "p_documents": [ … ] }
```

It performs **one transaction**:

1. **upsert the applicant** on `(owner_id, lower(email))` — reuses the row if the
   person has applied before; raises `applicant email is required` if the email is missing
2. **insert the application**, `on conflict (applicant_id, job_id) do nothing`
3. **insert the screening run** (uses the id returned by step 2 — the caller never
   has to pass it around)
4. **insert one `application_documents` row** per element of `p_documents`

Response:

```json
{ "created": true,  "reason": "created",                     "applicant_id": "…", "application_id": "…" }
{ "created": false, "reason": "already_applied_to_this_job", "applicant_id": "…", "application_id": "…" }
```

> ⚠️ **`created: false` is a success, not an error.** It means the applicant had
> already applied to that job; nothing was written and the workflow should carry on
> normally. Do not treat it as a failure or retry it.

Why the write was moved into the database:

| Property | Benefit |
|---|---|
| **Atomic** | any failure rolls all four inserts back — no half-written applicant with no application |
| **Idempotent** | re-running the same (email, job) writes nothing the second time |
| **Server-authoritative** | duplicate detection lives in the DB, so the future public careers site inherits the rule for free |
| **Race-safe** | two simultaneous submissions for the same job can't both win |

⚠️ **Legacy**: `store_application_screening(payload jsonb)` was superseded by
`store_application` and has been dropped. If an older copy of the project still has it,
its body references columns that no longer exist (`applications.gmail_message_id`,
`screening_runs.model_name`, …) and it will fail if invoked. Remove it:

```sql
drop function if exists public.store_application_screening(jsonb);
```

---

### `dashboard_stats` RPC

The **read** counterpart to `store_application`. The recruiter overview calls this
once instead of fetching rows and aggregating in JavaScript.

```sql
public.dashboard_stats() returns jsonb
```

- `language sql`, `stable`, **`security invoker`** — RLS still applies, so a
  recruiter only ever sees their own rows. **Do not change this to
  `security definer`;** that would turn it into a privileged back door.
- Returns one row:

```json
{
  "stats": {
    "total": 2, "awaiting": 0, "pass": 2, "review": 0, "reject": 0,
    "today": 2, "last7Days": 2, "last30Days": 2,
    "activeJobs": 1, "totalJobs": 1, "applicants": 2,
    "avgScore": 90, "firstApplicationAt": "2026-10-19T15:13:21.734223+00:00"
  },
  "overTime": [ { "date": "2026-10-19", "count": 2 }, … ],
  "byJob":    [ { "title": "Automation Specialist", "count": 2 } ]
}
```

Notes:

- **"Latest screening" uses `distinct on (application_id) … order by application_id, created_at desc`** —
  the Postgres-native equivalent of "most recent run per application". No JS
  de-duplication anywhere.
- `overTime` is **zero-filled for 30 days** (`generate_series` left-joined onto
  applications) so the chart has a continuous axis rather than jumping between
  sparse dates.
- `byJob` is capped at **8** rows and ordered by volume.
- `avgScore` is `null` when nothing has been scored — the UI must render that as
  an em dash, not `0`.
- `awaiting` counts applications with **no screening run at all**, so
  `awaiting + pass + review + reject = total`.

---

## Known issues / history

- ✅ `applicants.name` → `applicants.full_name` everywhere.
- ✅ `jobs.employment_type` restored (it does exist).
- ✅ `jobs.requirements` and `jobs.salary_range` removed (they do not exist).
- ✅ `application_documents.content_text` → `extracted_text`; `file_path` → `storage_path`.
- ✅ `screening_runs.explanation` → `reason`.
- ✅ `applications.source` removed (does not exist).
- ✅ Next.js 16: dynamic route `params` is a Promise — `[id]` pages `await params`.
- ✅ Attachment originals stored in `applicant-documents` under `{gmailMessageId}/{fileName}`;
  `application_documents.storage_path` matches the uploaded object exactly.
- ✅ Storage SELECT policy `read own linked applicant documents` added — keyed off
  `application_documents.owner_id`, since n8n's objects have a `NULL` owner.
- ✅ `applicants_owner_email_unique` and `applications_applicant_job_unique` added:
  one applicant per email, one application per applicant per job.
- ✅ All four writes replaced by the single atomic `store_application` RPC.
- ✅ `app/api/documents/[id]/route.ts` added — server-side download of the stored
  original, RLS-scoped, so the bucket stays private.
- ⚠️ **Gotcha worth remembering**: a writer that omits `email` bypasses
  `applicants_owner_email_unique` (the index is partial) and creates a *new*
  applicant every run, which also bypasses the one-application-per-job rule.
  Always send an email.
- ✅ `applicants_email_required` CHECK added — the NULL-email loophole is closed
  at the database level, not just in `store_application`.
- ✅ `store_application_screening(jsonb)` dropped.
- ✅ `dashboard_stats()` added — the overview aggregates in SQL instead of pulling
  every screening row into Node. `getRecentApplications` now embeds
  `screening_runs(...)` rather than running a second query plus a JS dedupe.
- ✅ Overview rebuilt: 4 KPI cards with context lines, a secondary stat strip, an
  area trend over a zero-filled 30-day series, a donut with a centre total, and a
  horizontal bar list for jobs.
