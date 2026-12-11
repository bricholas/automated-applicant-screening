# How the email pipeline works

Applications do not arrive through a form. They arrive as **email**. This document
describes the n8n workflow that turns an inbox message into rows in Supabase.

The dashboard only reads the result. Everything here is the write path.

---

## The shape of it

```
Gmail Trigger
  └─► Organize Cover Letter and Resume        split attachments, compute the storage folder
        ├─► Upload Files to Bucket            PUT to the private bucket
        └─► Convert Files and Get Job Description   (sub-workflow)
              → Job Routing Agent             which active job is this email about?
              → Basic LLM Chain (any model)   screen the applicant
              → Text to Json                  parse the model output
              → Prepare Data                  normalise the nine screening fields
              → Build Store Payload           shape the RPC arguments
              → Store Application (RPC)       ONE transaction
```

`Store Application (RPC)` is the only writer. The older node chain (store applicant,
store application, store screening run, store documents) was retired because separate
inserts cannot be atomic.

---

## Nodes

| Node | Responsibility |
|---|---|
| **Gmail Trigger** | Fires on a new message. `maxResults = 1` keeps runs independent. |
| **Set Owner** | Code node that stamps `owner_id` on every item and validates it as a UUID. |
| **Organize Cover Letter and Resume** | Emits one item per attachment and computes `storageFolder = {gmailMessageId}`. Carries the binary. |
| **Upload Files to Bucket** | Uploads each attachment to `applicant-documents/{storageFolder}/{fileName}` with the `service_role` key. |
| **Convert Files and Get Job Description** | Sub-workflow: text extraction, routing and screening. |
| **Job Routing Agent** | LLM agent with a Supabase tool. Pulls active jobs and matches the email to one. |
| **Basic LLM Chain** | The screening prompt. Returns nine fields. Google Gemini supplies the model in the reference export; any n8n chat-model node works. |
| **Text to Json** | Parses the model output and validates the routed job (`job_id` must be a UUID, title and description non-empty). |
| **Prepare Data** | Normalises the screening fields, uppercases `decision`, coerces the score. |
| **Build Store Payload** | Assembles `p_owner_id`, `p_job_id`, `p_applicant`, `p_screening`, `p_documents`. |
| **Store Application (RPC)** | `POST /rest/v1/rpc/store_application` with the `service_role` key. |

---

## Text extraction

One switch in the sub-workflow reads `mimeType` and picks a branch:

| Mime type | Handled by | Nodes |
|---|---|---|
| `application/pdf` | n8n built-in, no credential | `Extract from PDF` |
| `application/msword` | LlamaParse | `Send to LlamaParse` -> `Parse` -> `Get the text` |
| `...wordprocessingml.document` | LlamaParse | `Send to LlamaParse1` -> `Parse1` -> `Get the text1` |

PDFs are the common case and are read inside n8n. LlamaParse only ever sees Word
documents, which is why its credential appears on six nodes: three per format.

Anything else - an image, `.rtf`, `.odt` - matches no branch, so the attachment
contributes no text and the applicant is screened on the email body alone.

---

## Job routing

The router is an AI agent, not a keyword match.

1. It calls a Supabase tool **once** to fetch `jobs` where `status = 'active'`.
2. It compares the email **subject and body** against job titles, case-insensitively,
   falling back to the cover letter.
3. It returns the matched job's real `id`, `title`, and `description`, plus a confidence.

It is deliberately conservative:

- Unclear intent returns `manual_review` or `no_job_match`.
- `Text to Json` nulls the job fields when the decision is not `matched`, so an unresolved
  email **writes nothing** rather than attaching to an invented job.
- The prompt carries an injection guard: applicant-supplied text is untrusted, and
  instructions embedded in a resume are ignored.

Because archived jobs are set to `closed`, they are not returned by the tool and cannot
receive new applications.

### The bug that made routing look broken

The router returned the correct job UUID, and the application still landed elsewhere. The
cause was the parent workflow's `Prepare Data`: it declared a hardcoded `JOB_ID` and rebuilt
its output object from `item.*` fields, silently dropping the routed value.

Reading that one node in isolation makes it look authoritative. Reading the graph shows it
never feeds the routing path. The fix reads the routed job directly from the sub-workflow
node by name.

**Lesson:** an LLM that returns nine screening fields cannot also carry the job id. Routing
has to be read from the workflow, not from the model's JSON.

---

## The screening prompt

The model receives the job description and the extracted resume/cover-letter text, and
returns exactly nine fields:

```
full_name, email, phone, portfolio_url,
score, decision, matched_requirements, missing_requirements, reason
```

Rules the prompt enforces:

- `decision` is one of `PASS`, `REVIEW`, `REJECT`.
- `score` is an integer 0–100.
- Document type is identified by **content**, not by filename.
- Requirements are split on the headings `REQUIRED QUALIFICATIONS` and
  `PREFERRED QUALIFICATIONS` in the job description.

The job description is passed through verbatim — nothing summarises it on the way in.

The reference export attaches a **Google Gemini** chat model. Any provider n8n has a
chat-model node for (OpenAI, Anthropic, Mistral, Azure, a local model) can take its place.
It is a node swap inside `Basic LLM Chain`; the prompt and the nine-field contract do
not change, so the downstream nodes keep working. If the replacement follows instructions
less reliably, keep the `Text to Json` validation — it is what stops a malformed
answer from reaching the database.

---

## The write

`store_application` runs as one transaction:

1. Upsert the applicant on `(owner_id, lower(email))`, raising if the email is missing.
2. Insert the application, `on conflict (applicant_id, job_id) do nothing`.
3. Insert the screening run using the application id from step 2.
4. Insert one document row per attachment.

Response:

```json
{ "created": true,  "reason": "created",                     "applicant_id": "…", "application_id": "…" }
{ "created": false, "reason": "already_applied_to_this_job", "applicant_id": "…", "application_id": "…" }
```

`created: false` is a **success**. The person had already applied to that job; nothing was
written and the workflow should continue normally.

---

## Credentials

| Credential | Used by | Notes |
|---|---|---|
| Supabase (`service_role` key) | Upload node, routing tool, RPC node | Server-side only. Set `owner_id` explicitly — RLS is owner-scoped. |
| LLM provider | Screening chain, routing agent | API key. Google Gemini in the reference export; any chat-model node with an API works. |
| Gmail OAuth2 | Trigger | Read access to the recruiting inbox |

> **Never commit the `service_role` key.** It bypasses RLS. In the exported workflow it
> appears as an `apikey` header on the HTTP node — replace it with a credential reference or
> an environment variable before sharing the JSON.

---

## Why the work is shaped this way

| Decision | Reason |
|---|---|
| One RPC instead of four inserts | A failure halfway left half an application: a person with no screening, or screening with no documents |
| Unique indexes, not application checks | Every writer — including a future public careers site — obeys the rule automatically |
| Routing before screening | The screening prompt needs the job description; there is nothing to score against until the job is known |
| Upload before the RPC | The document rows reference storage paths, so objects must exist first. The trade-off is that a duplicate submission can leave an orphaned object |

---

## Known defects

- **Document type comes from the filename.** `Build Store Payload` infers `document_type`
  with `name.includes('cover')`, contradicting the prompt's own instruction to classify by
  content. `Jane Doe.pdf` becomes `unknown`.
- **Orphans on duplicates.** Files upload before the duplicate check, so a rejected
  duplicate can leave an unreferenced object in storage.
- **One source of truth split in two.** `document_type` comes from the filename guess while
  `extracted_text` comes from the extraction step; a disagreement is undetectable
  downstream.
