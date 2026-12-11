# Setup

How to run the dashboard and the email pipeline from scratch.

The system has three parts: a Supabase project, this Next.js app, and the n8n workflow.
You can run the dashboard without n8n if you seed data yourself, but the pipeline is the
point.

> This is the quick version. The formal, fill-in-the-blanks deployment guide is
> [setup/runbook.md](../setup/runbook.md), which walks through Supabase → LlamaParse
> → n8n → website in order.

---

## Prerequisites

| Requirement | Notes |
|---|---|
| Node.js 20+ | The app uses Next.js 16 |
| A Supabase project | Free tier is enough |
| An n8n instance | Cloud or self-hosted, with the Gmail credential and an LLM API key |
| A Gmail account | The inbox that receives applications |

---

## 1. Create the database

In the Supabase SQL editor, run the migrations **in order**:

| File | Contents |
|---|---|
| `supabase/migrations/0001_initial_schema.sql` | Tables, constraints, unique indexes, RLS policies, storage bucket and policy |
| `supabase/migrations/0002_functions.sql` | `store_application` and `dashboard_stats` |
| `supabase/migrations/0003_archive_jobs.sql` | `jobs.deleted_at` for archiving postings that have applications |
| `supabase/migrations/0004_dashboard_stats_archived.sql` | Replaces `dashboard_stats()` so archived postings stop counting in the overview |

Each file is safe to re-run. Run each one as a single query - paste the whole file rather
than splitting it at the semicolons - and run them in the listed order: `0002` defines
functions that `0004` replaces, and `0004` reads a column that `0003` adds. The file names
are for reading order, not for the Supabase CLI, so `supabase db push` will not find them.

After `0001`, verify:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

All five tables should show `rowsecurity = true`.

---

## 2. Create a recruiter account

There is **no public signup**. In the Supabase dashboard:

**Authentication → Users → Add user → Create new user**

Set an email and password. That account signs in at `/login`.

Copy its **user id** (`Authentication → Users → click the user`). That UUID is the
`owner_id` every row must carry, and it is the value the n8n `Config` node needs.

---

## 3. Run the dashboard

Create `.env.local` in the project root:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Both values are under **Project Settings → API**. The publishable key is safe for the
browser; RLS enforces access. The `service_role` key must **never** appear in this file.

```bash
npm install
npm run dev
```

Open http://localhost:3000, sign in, and create a job posting. The dashboard is now
usable — applications will appear once the pipeline writes them.

### Verify the build

```bash
npm run build
npm run lint
npx tsc --noEmit
```

---

## 4. Import the n8n workflow

Import **both** files, sub-workflow first (**Workflows → Import from file**):

1. `n8n/convert-files-and-get-job-description.workflow.json`
2. `n8n/applicant-screening.workflow.json`
3. In the main workflow, open **Convert Files and Get Job Description** and pick the
   sub-workflow you just imported from the dropdown. The internal id changes on import, so
   this step cannot be skipped — see [import order](../n8n/README.md#import-order-matters).

Then configure five credentials:

| Credential | Where it is used |
|---|---|
| **Supabase service role** - Custom Auth, JSON body with `apikey` and `Authorization` | Upload node and RPC node |
| **Supabase API** - project URL + `service_role` key | The routing agent's Supabase tool |
| **LLM provider** - API key (Google Gemini in the reference workflows) | Both model nodes |
| **Gmail OAuth2** | The trigger |
| **Llama Parse** - Header Auth, `Authorization: Bearer <key>` | The six LlamaParse nodes, which handle `.doc` and `.docx` only |

The Custom Auth body, with the `service_role` key in both places:

```json
{
  "headers": {
    "apikey": "<service_role key>",
    "Authorization": "Bearer <service_role key>"
  }
}
```

### How attachment text is extracted

The sub-workflow switches on the attachment `mimeType`:

| Mime type | Handled by | Nodes |
|---|---|---|
| `application/pdf` | n8n built-in, no credential | `Extract from PDF` |
| `application/msword` (`.doc`) | LlamaParse | `Send to LlamaParse` -> `Parse` -> `Get the text` |
| `...wordprocessingml.document` (`.docx`) | LlamaParse | `Send to LlamaParse1` -> `Parse1` -> `Get the text1` |

PDFs are the common case and never leave n8n. LlamaParse exists for Word documents, which
is why its credential covers six nodes: three per format. Any other type - an image,
`.rtf`, `.odt` - matches no branch, so that attachment contributes no text.

### Set the owner

Open the **Set Owner** node and set `owner_id` to the recruiter's user id from step 2.
Every row the workflow writes is stamped with it; RLS is owner-scoped, so a wrong value
produces rows nobody can see.

### Check the two project URLs

Two nodes carry the project's address as a hardcoded URL:

```
Upload Files to Bucket  -> https://<project-ref>.supabase.co/storage/v1/object/applicant-documents/...
Store Application (RPC) -> https://<project-ref>.supabase.co/rest/v1/rpc/store_application
```

Update both if you are not using the original project, keeping the paths and the `{{ }}`
expressions intact. The routing tool (`Get many rows in Supabase`) is a Supabase integration
node and has no URL of its own: it reads the project from the `Supabase API` credential above.
The bucket in the first URL is `applicant-documents`; migration `0001` creates it, so it only
needs editing if you renamed the bucket.

---

## 5. Test end to end

1. Make sure at least one job has status `active` — the router only sees active jobs.
2. Send an email to the connected inbox with:
   - a subject naming the job, e.g. `Application - Data Analyst`
   - a resume attached (PDF)
   - optionally a cover letter
3. Watch the n8n execution. A successful run ends at **Store Application (RPC)** with
   `created: true`.
4. Refresh the dashboard: the application appears under **Applicants** with a score and
   decision.

> An email whose subject does not name an active job may return `manual_review` or
> `no_job_match`, in which case **nothing is written**. That is the guard working, not a
> failure — make the subject explicit.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Everything redirects to `/login` | No session, or wrong env vars | Check `.env.local`, sign in again |
| `column jobs.deleted_at does not exist` | Migration 0003 not applied | Run it, then `notify pgrst, 'reload schema';` |
| Dashboard shows zeros after an application | RLS: rows belong to a different `owner_id` | Correct the `Config` node and re-run |
| `applicant email is required` | The email was never extracted | Check the `Prepare Data` fallback chain: model → sub-workflow → Gmail sender |
| Application landed on the wrong job | Router confidence was low or the subject was vague | Check the Job Routing Agent output; use explicit subjects |
| `created: false` | Duplicate submission | Success — the person already applied to that job |
| Download returns 404 | Storage object missing | Check the upload node's run output |
| Download returns 410 | The job posting was archived | Expected — the original is withheld by design |

---

## Deploying the dashboard

The app is a standard Next.js project. Vercel works with no changes:

1. Import the repository.
2. Add the two `NEXT_PUBLIC_*` environment variables.
3. Deploy.

Supabase Auth redirect URLs must include the deployed origin. Do not add the
`service_role` key to the hosting provider — only the email pipeline needs it, and it
runs on n8n.
