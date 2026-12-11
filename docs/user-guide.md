# Dashboard user guide

This is the recruiter's side of the system. Applications arrive on their own; this guide
covers what you see and what you can do with it.

> The dashboard is a **review surface**. It never scores an applicant and never edits the
> screening workflow — it shows what the email pipeline already decided.

---

## Signing in

There is no public signup. Recruiter accounts are created by an administrator in
**Supabase Dashboard → Authentication → Users → Add user**, then signed in at `/login`
with email and password.

If you are signed out, every `/dashboard` route redirects to `/login`.

---

## Overview


The landing page answers "what needs my attention?" in one screen.

### The four lead metrics

| Card | What it counts |
|---|---|
| **Total Applications** | Every application received, all time. The sub-line shows how many arrived in the last 30 days. |
| **Awaiting Review** | Applications with **no screening run at all** — the pipeline has not finished with them. |
| **Screened** | Applications with a decision: PASS + REVIEW + REJECT. |
| **Active Jobs** | Postings with status `active`. The sub-line shows the total, and how many are inactive. |

`Awaiting Review + Screened = Total Applications`. If those don't add up, a screening run
is missing and the pipeline stopped partway.

### The context strip

| Field | Meaning |
|---|---|
| **Today** | Applications received since midnight (UTC) |
| **Last 7 days** | Rolling week |
| **Applicants** | Distinct people, not applications — one person can apply to several jobs |
| **Average score** | Mean score across all screening runs. Shows **—** when nothing is scored |
| **Tracking since** | Timestamp of the oldest application |

### The charts

- **Applications over time** — the last 30 days, zero-filled, so a quiet day shows as zero
  rather than disappearing from the axis.
- **Screening decisions** — the latest run per application, split PASS / REVIEW / REJECT.
  If an application was screened twice, only the newest run counts.
- **Applications by job** — roles ranked by volume, capped at eight.
- **Recent applications** — the newest eight, with the latest decision and score.

---

## Jobs


### The list

Each row shows the posting, department, location, employment type, status, application
count, and when it was created. Archived postings are **not** listed — see
[Archiving](#archiving-a-posting).

### Creating a posting

**Jobs → New job.** Title and description are required; department, location, and
employment type are optional. Status defaults to `active`.

> **The description is load-bearing.** The screening prompt reads it literally and splits
> requirements on the exact headings `REQUIRED QUALIFICATIONS` and
> `PREFERRED QUALIFICATIONS`. A description without those headings still works, but the
> model has to guess what is required and scores get noisier.

### Statuses

| Status | Effect |
|---|---|
| `active` | Listed in Jobs **and** visible to the email router — applications can arrive |
| `paused` | Hidden from the router; existing applications stay |
| `draft` | Same as paused; for postings not yet published |
| `closed` | Same as paused; used when a role is filled |

Only `active` jobs are eligible for automatic routing. If an email arrives for a paused
job, the router returns no match and nothing is written.

### Editing

**Jobs → open a posting → Edit.** Title, department, location, employment type,
description, and status are editable. The edit form is blocked for archived postings.

### Archiving a posting

Deleting a posting that **has applications** archives it instead of destroying it:

1. The posting disappears from Jobs.
2. Its status becomes `closed`, so the email router ignores it.
3. The applications stay, with the job title still shown.
4. Screening results and extracted document text are kept.
5. **Download is disabled** for those applications.

This is deliberate: `applications.job_id` is `NOT NULL`, so deleting the job row would
orphan or destroy the applicant history. A posting with **no** applications is deleted
permanently — the confirmation dialog says which case you are in.

Archived postings can still be opened by URL (for example from an application's Job
Position link) and show an amber banner. They cannot be edited or edited back into service
from the UI; create a new posting instead.

---

## Applicants


Every application, newest first. Columns:

| Column | Meaning |
|---|---|
| **Applicant** | Name and email, linking to the detail page |
| **Job** | The posting applied to. An amber **archived** label means the posting was deleted |
| **Applied** | Date and time received |
| **Score** | Latest screening score, 0–100, or **—** if unscored |
| **Decision** | `PASS`, `REVIEW`, `REJECT`, or `Pending` |
| **Status** | The application's own status (`received`, `screened`, …) |

Decision and status are different things: `decision` is the model's verdict,
`status` is where the application sits in the pipeline.

### The application detail page


| Section | Contents |
|---|---|
| **Resume / Cover Letter** | The original filename, a **Download** button, and the full extracted text |
| **Application Details** | Job position, department, email, phone, portfolio link, and when it was applied |
| **Screening Analysis** | Score, decision, matched requirements, missing requirements, and the model's reason |

Downloads stream through `/api/documents/[id]`, which is scoped to the signed-in
recruiter. The storage bucket is private; there are no public URLs.

**Downloads are hidden when the job is archived**, and the route returns `410 Gone` for
those documents. Extracted text remains readable.

---

## Empty and error states

The dashboard never shows mock data. A new account shows zeros and empty-state messages;
a failed query shows an error card with the underlying message rather than a blank page.

If the Overview fails but the rest of the app works, the usual cause is the
`dashboard_stats()` function — see `docs/database-schema.md`.

---

## Common questions

**An applicant applied twice to the same job — why didn't a second application appear?**
The database enforces one application per person per job. The second submission is
rejected silently and reported as a success with `created: false`.

**Can the same person apply to two different jobs?**
Yes. Their applicant row is reused; a new application row is created.

**Why is a job missing from the Jobs list?**
It was archived, or it is filtered as `draft`/`paused` — archived jobs are hidden
entirely, while paused and draft jobs still appear with their status.

**Why does an application say Pending?**
No screening run has been written yet. The email pipeline may have failed before the
`store_application` call.

**Why can't I download a file?**
Either the application belongs to an archived posting (button hidden, route returns 410),
or the storage object is missing (route returns 404).
