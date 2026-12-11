---
title: Setting Up
subtitle: Applicant Screening Pipeline
---

# What this guide is

Four phases, in order. Each one gives you something the next one needs.

| Phase | You end up with | Done | Date |
|---|---|---|---|
| 1. Supabase | The database, a login account, and four values | ☐ | |
| 2. LlamaParse | An API key that turns Word attachments into text (PDFs need no key) | ☐ | |
| 3. n8n | The automation that reads email and saves applications | ☐ | |
| 4. Website | The dashboard you sign in to | ☐ | |

Every step has the same shape:

- **Do this** - what to click or run.
- **Done when** - how you know it worked.

Screenshots are not stored in this repository; every step names the panel, the field and the
value instead, so this file is the complete record.

> **One secret rule.** The `service_role` key can read and write every row in the
> database. It goes into n8n and nowhere else: not the website, not this document, not
> GitHub.

# Before you start

Have these ready:

- [ ] A Supabase account
- [ ] An n8n account (Cloud or self-hosted)
- [ ] A LlamaParse account
- [ ] A Google account for the inbox that receives applications
- [ ] An API key for an LLM provider (Google Gemini in the reference workflow)
- [ ] Node.js 20 or newer, if you are running the website on your own machine

# Phase 1 - Supabase

**What this phase does:** creates the database, the tables, and the login account. At the
end you have four values that phases 3 and 4 need.

## 1.1 Create the project

1. Sign in at supabase.com.
2. Click **New project**.
3. Name it something you will recognise later, for example `ats-production` or
   `ats-acme`. Use the client or company name, not "test".
4. Save the database password in a password manager.
5. Choose the region closest to the people who will use the dashboard.
6. Click **Create**.

**Done when:** the project opens and the dashboard stops showing the provisioning spinner.
Give it a minute or two.


## 1.2 Run the SQL

The repository ships four SQL files. They create the tables, the rules, and the functions.

1. Open **SQL Editor** in the left sidebar.
2. Click **New query**.
3. Open `supabase/migrations/0001_initial_schema.sql`, copy the whole file, paste it in,
   and click **Run**.
4. Repeat for `0002_functions.sql`, `0003_archive_jobs.sql`, and
   `0004_dashboard_stats_archived.sql`, in that order.

Run each file as **one** query - paste the whole file, do not split it at the semicolons.
These files are named for reading order, not for the Supabase CLI, so `supabase db push`
will not pick them up; the SQL editor is the intended path.

Every file is safe to re-run. Each statement either creates only what is missing or replaces
what it defines, so pasting one twice does nothing the second time - if a paste fails
halfway, fix the cause and run that whole file again.

**Done when:** every file finishes with `Success` and no red error. The last statements of
each file are verification queries, so expect a few rows back rather than "No rows returned".

The order matters. `0002` creates functions that `0004` replaces, and `0004` uses a column
that `0003` adds.


## 1.3 Create the login account

The dashboard has no signup page. You create the recruiter's account here.

1. Open **Authentication → Users**.
2. Click **Add user → Create new user**.
3. Enter an email and a password. This is what the recruiter signs in with.
4. Open the new user and copy the **User UID**.

**Done when:** the user appears in the list and you have the UUID.

That UUID is the `owner_id`. Every application the automation saves is stamped with it.
If it is wrong, the dashboard shows nothing even though the automation "worked".


## 1.4 Copy the values

Open **Project Settings → API** and copy:

| Value | Where it goes later |
|---|---|
| Project URL | n8n and the website |
| Publishable key | The website only |
| `service_role` key | n8n only. Never the website |
| User UID from 1.3 | The n8n Set Owner node |

**Done when:** you have all four written down somewhere safe, and the two secret values are
in a password manager rather than this document.


# Phase 2 - LlamaParse

**What this phase does:** gives you one API key, for the Word attachments. PDFs are read
by n8n's built-in **Extract from File** node and need no account; `.doc` and `.docx`
files are sent to LlamaParse instead. You will paste the key into n8n in phase 3.

If every application you receive is a PDF, this phase costs one minute and nothing more -
but Word documents are common enough that the reference workflow carries both paths.

## 2.1 Create the account

1. Sign in at cloud.llamaindex.ai.
2. Complete the signup if you are new.

**Done when:** you can see the dashboard.

## 2.2 Find the API key

1. Open **API keys**.
2. Click **Create key**.
3. Copy it straight away. It starts with `llx-` and is shown only once.

**Done when:** you have the key in a password manager.

Do not paste it into this document. It goes into n8n in step 3.4, as the value
`Bearer <key>`.


## 2.3 Optional: check the key works

Skip this if you want to move on. If the key is wrong, nothing downstream will work, so it
is worth one minute.

In PowerShell use `curl.exe`, not `curl`.

Test with a **Word document** (`.docx`), not a PDF: Word files are the only thing the
workflow sends to LlamaParse. PDFs are extracted inside n8n and never reach this API.

```bash
curl.exe -X POST https://api.cloud.llamaindex.ai/api/v1/parsing/upload `
  -H "Authorization: Bearer <LLAMAPARSE_KEY>" `
  -F "file=@path/to/resume.docx"
```

**Done when:** the response contains an `id`. That is the parsing job. You do not need to
wait for it here; phase 3 does the waiting.

# Phase 3 - n8n

**What this phase does:** builds the automation. It watches the inbox, extracts the
document text, picks the right job, asks an LLM to screen the applicant, and saves the
result with one database call.

## 3.1 Import the main workflow

1. Open **Workflows**.
2. Click **Import from file**.
3. Choose `n8n/applicant-screening.workflow.json`.

**Done when:** the workflow opens and shows the Gmail trigger and the RPC node.


## 3.2 Import the sub-workflow

Repeat the same import with
`n8n/convert-files-and-get-job-description.workflow.json`.

**Done when:** a second workflow exists with the LlamaParse nodes and the screening prompt.

## 3.3 Connect the two workflows

The main workflow calls the sub-workflow through an internal id. That id changes when you
import, so the link is broken until you fix it.

1. Open the **main** workflow.
2. Click the **Convert Files and Get Job Description** node.
3. In the **Workflow** dropdown, choose the sub-workflow you imported in 3.2.
4. Save.

**Done when:** the node shows the sub-workflow's name and has no warning icon.

This is the step people skip. The symptom is a run that fails immediately with a
missing-workflow error.


## 3.4 Create the credentials

You need five. Create them under **Credentials → New**, then open each node and select the
matching one.

| Name it | Type | What you paste | Used by |
|---|---|---|---|
| `Supabase service role` | Custom Auth (JSON header body) | `apikey` **and** `Authorization`, both = the `service_role` key | Upload Files to Bucket, Store Application (RPC) |
| `Supabase API` | Supabase API | Project URL + `service_role` key | The routing agent's job lookup |
| `LLM provider` | Google Gemini API (or your provider) | Your API key | Both model nodes: the screening chain and the routing agent |
| `Gmail` | Gmail OAuth2 | Sign in as the recruiting inbox | The trigger |
| `Llama Parse` | Header Auth | Name `Authorization`, value `Bearer <LlamaParse key>` | All six LlamaParse nodes in the sub-workflow |

The Supabase HTTP credential is the one people get wrong. Do not use a plain Header Auth
with a single `apikey`: pick the credential type the import carries (n8n labels it **Custom
Auth**; some versions call it *Templated Custom Auth*) and paste this into its JSON body,
replacing the key in both places:

```json
{
  "headers": {
    "apikey": "<service_role key>",
    "Authorization": "Bearer <service_role key>"
  }
}
```

The `service_role` key is the legacy JWT under **Project Settings -> API -> Project API
keys**. It bypasses RLS, so it belongs on the n8n side only.

**Done when:** no node in either workflow shows a warning triangle.

Three details that cost people an evening:

- The two HTTP nodes share **one** credential. Create it once, then select it on both.
- There are **two** model nodes: `Basic LLM Chain` in the main workflow and `AI Agent` in
  the sub-workflow. The export leaves the sub-workflow's one empty, so select the
  credential on both.
- LlamaParse appears **six** times: `Send to LlamaParse`, `Parse` and `Get the text` for
  `.doc`, then the same three with a `1` suffix for `.docx`. One credential, six
  dropdowns. PDFs never reach them - `Extract from PDF` is a built-in n8n node.

Two of these point at Supabase. That is not a mistake: one is a raw HTTP header, the other
is the Supabase integration the routing agent uses.


## 3.5 Set the owner id

1. Open the **main** workflow.
2. Click the **Set Owner** node.
3. Replace `your-owner-id` with the User UID from step 1.3.

```js
const ownerId = '<your user UID>'
```

4. Save.

The node checks the format before it writes anything, so an unedited copy stops with
`Set Owner: "your-owner-id" is not a UUID...` instead of writing rows the dashboard
cannot see.

**Done when:** the UUID matches the one in Supabase.


## 3.6 Check the two project URLs

The import carries the original project's address inside two nodes. Edit both so they point
at your project:

1. **Store Application (RPC)** - `https://<your-ref>.supabase.co/rest/v1/rpc/store_application`
2. **Upload Files to Bucket** - `https://<your-ref>.supabase.co/storage/v1/object/applicant-documents/...`

Replace only the `<ref>` part; the paths and the `{{ }}` expressions stay as they are.

The routing tool (`Get many rows in Supabase`) needs no edit. It is a Supabase integration
node with no URL of its own - it reads the project from the `Supabase API` credential you
created in 3.4.

The bucket in the upload URL must be `applicant-documents`. Migration 0001 creates it, so it
matches unless you renamed it.

**Done when:** both URLs show your project, not `YOUR-PROJECT-REF`.

## 3.7 Turn it on

Open the **main** workflow and switch it **Active**.

**Done when:** the toggle is on. An inactive workflow does not watch the inbox.

## 3.8 Test it

1. Make sure at least one job exists and is `active`. Create it in the dashboard in phase 4,
   or add the row directly in Supabase if the website is not running yet.
2. Send an email to the watched inbox. Put the job title in the subject, for example
   `Application - Customer Support Specialist`, and attach a PDF resume.
3. Open the execution in n8n and look at the last node, **Store Application (RPC)**.

**Done when:** the output says `created: true`.

| What you see | What it means |
|---|---|
| `created: true` | Saved. Check the dashboard |
| `created: false` / `already_applied_to_this_job` | This person already applied to this job. **Success**, not an error |
| `manual_review` or `no_job_match` | The email did not clearly name a job. Nothing was saved. Use a clearer subject |
| A red node | Open it and read the error. Credentials and URLs are the usual cause |


# Phase 4 - Website

**What this phase does:** runs the dashboard the recruiter uses. It only reads. n8n is the
only thing that writes.

## 4.1 Download the code

Either clone it or download the ZIP:

```bash
git clone <repository-url>
cd ats-dashboard
```

**Done when:** you have the folder on your machine and a terminal open inside it.

## 4.2 Create `.env.local`

Create a file named `.env.local` in the project root, next to `package.json`:

```
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
```

Use the values from step 1.4. Only these two. The `service_role` key must not appear here.

**Done when:** the file exists with exactly two lines.


## 4.3 Install and run

```bash
npm install
npm run dev
```

**Done when:** the terminal shows a local address, and opening it takes you to `/login`.

Sign in with the account from step 1.3.

## 4.4 Create the first job

1. Open **Jobs → New job**.
2. Fill in the title and description. Keep the status `active`.
3. In the description, include the headings `REQUIRED QUALIFICATIONS` and
   `PREFERRED QUALIFICATIONS`.

**Done when:** the job appears in the list with status `active`.

Those two headings are not decoration. The screening prompt splits the job description on
them, so a description without them produces vaguer scores.

## 4.5 Put it online (optional)

1. Import the repository into Vercel.
2. Add the same two `NEXT_PUBLIC_*` variables.
3. Deploy.
4. In Supabase, open **Authentication → URL Configuration** and add the deployed address to
   **Redirect URLs**.

**Done when:** you can sign in on the deployed address.

Do not add the `service_role` key to Vercel. Only n8n needs it.


# Final check

- [ ] Four SQL files ran without errors
- [ ] The recruiter account exists and you have its UID
- [ ] You can sign in at `/login`
- [ ] LlamaParse key saved
- [ ] Both workflows imported
- [ ] The sub-workflow is selected in the Execute Workflow node
- [ ] Five credentials created, no warning triangles
- [ ] `Set Owner` has the right `owner_id`
- [ ] Both project URLs point at your Supabase project
- [ ] The workflow is Active
- [ ] A test email produced `created: true`
- [ ] The application appears in the dashboard with a score
- [ ] Download opens the original PDF
- [ ] Sending the same email again returns `created: false`

# If something goes wrong

| Symptom | Likely cause | Fix |
|---|---|---|
| The dashboard is empty after a successful run | `owner_id` does not match the signed-in user | Fix the Set Owner node, run the email again |
| Everything redirects to `/login` | Missing or wrong `.env.local` | Check the two values, restart `npm run dev` |
| `column jobs.deleted_at does not exist` | SQL files ran out of order | Run `0003`, then `0004` |
| `applicant email is required` | The email was not extracted from the documents | Check the execution's document text |
| Execute Workflow fails instantly | Sub-workflow not connected | Repeat step 3.3 |
| LlamaParse returns 401 | Header is missing the word `Bearer` | Value must be `Bearer llx-...` |
| The email was ignored | The job is not `active` | Set it to active and resend |
| `created: false` | Duplicate application | Expected. The person already applied to that job |

# Appendix: what the pieces do

| Piece | Job |
|---|---|
| Supabase | The database, and the login for the dashboard |
| LlamaParse | Turns Word attachments into text; PDFs use the built-in extractor |
| LLM | Reads the text against the job description and scores it |
| n8n | Runs the whole sequence when an email arrives |
| Website | Shows the results to the recruiter |

## The duplicate rule

One person can apply to many jobs, but never twice to the same job. The database enforces
this, not the automation, so any future writer obeys the same rule.

A duplicate submission returns `created: false`. That is a success.

## Archived jobs

Deleting a job that has applications archives it instead of erasing it. The posting
disappears, the applications and their screening stay, and downloads for those documents
are disabled. A job with no applications is deleted permanently.

---
