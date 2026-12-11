# n8n workflows

The email pipeline lives in two n8n workflows:

| File | Workflow |
|---|---|
| `convert-files-and-get-job-description.workflow.json` | Sub-workflow: PDF extraction, job routing, LLM screening |
| `applicant-screening.workflow.json` | Parent: Gmail trigger, uploads, RPC write |

> **The exported JSON files are not in this repository.** The workflow runs on an n8n
> instance; the files below describe what it contains, how to import it and which
> credentials it needs.
>
> To publish your own copy, export both workflows with **Workflow menu → Download**, run
> the [publishing checklist](#publishing-checklist) on each, and save them here under the
> names above. Without the exports the automation is documented but not reproducible.

---

## Import order matters

1. Import **`convert-files-and-get-job-description.workflow.json`** first.
2. Import **`applicant-screening.workflow.json`** second.
3. Open the parent and select the **Convert Files and Get Job Description** node. It
   references the sub-workflow by internal id, which changes on import — pick the
   sub-workflow you just imported from the dropdown.

If you skip step 3, the parent runs and the Execute Workflow node fails with a missing
workflow error.

---

## Credentials

| Credential | Type | Used by |
|---|---|---|
| `Supabase` | Custom Auth — JSON body with `apikey` **and** `Authorization: Bearer`, both = the **`service_role`** key | Upload Files to Bucket, Store Application (RPC) |
| `Supabase` | Supabase API | The routing agent's "Get many rows" tool |
| `LLM provider` | Google Gemini API in the reference export; any n8n chat-model credential | Both model nodes: the screening chain and the routing agent |
| `Gmail` | Gmail OAuth2 | The trigger |
| `Llama Parse` | Header Auth — name `Authorization`, value `Bearer <key>` | The six LlamaParse nodes (send / parse / fetch, twice: `.doc` and `.docx`) |

n8n creates credential stubs on import. Open each node and select or create the matching
credential.

> **The `service_role` key bypasses RLS.** It must never be committed. The versions in this
> folder have no key values — the `apikey` header is supplied by the credential.

---

## How attachments become text

The sub-workflow switches on the attachment mime type:

| Mime type | Path | Nodes |
|---|---|---|
| `application/pdf` | n8n built-in, no credential | `Extract from PDF` |
| `application/msword` | LlamaParse | `Send to LlamaParse` -> `Parse` -> `Get the text` |
| `application/vnd.openxmlformats-officedocument.wordprocessingml.document` | LlamaParse | `Send to LlamaParse1` -> `Parse1` -> `Get the text1` |

That is why there are six LlamaParse nodes: one three-node pipeline per Word format, not
two passes over the same file. A PDF never reaches LlamaParse.

Anything else - an image, `.rtf`, `.odt` - matches no branch and contributes no text.

---

## Swapping the model

Both workflows attach a **Google Gemini** chat model, but nothing in the design depends on
that provider. Any model with an n8n chat-model node works — OpenAI, Anthropic, Mistral,
Azure OpenAI, a local Ollama model — and two of them are used:

| Where | What it does |
|---|---|
| `AI Agent` in the sub-workflow | Job routing: matches the email to an active posting |
| `Basic LLM Chain` in the parent | Screening: scores the applicant against the job description |

To change provider, open the node, delete the Gemini model sub-node and attach the model
node you want, then pick its credential. The prompt, the routing guards and the nine-field
JSON contract stay exactly as they are, so `Text to Json`, `Prepare Data` and
`Build Store Payload` keep working.

Keep the `Text to Json` validation in place. It is what stops a malformed or off-contract
answer from reaching the database, and smaller or cheaper models produce those more often.

Two model-specific leftovers are harmless but easy to trip over:

- `Prepare Data` sets `model_name: 'gemini'` in the screening payload. The
  `store_application` function ignores that key, so it never reaches the database — update
  it if you want the export to read correctly.
- The routing agent's tool returns active jobs; a model that cannot follow the "do not
  guess" instruction will produce more `manual_review` outcomes, not wrong rows.

---

## Configuration

The parent workflow has a **Set Owner** Code node that injects `owner_id` into every item:

```js
const ownerId = '<recruiter user id>'
```

Set it to the `auth.users.id` of the recruiter who owns the data. RLS is owner-scoped:
a wrong value writes rows nobody can see.

> The committed export carries `your-owner-id` as the placeholder. The node checks the
> UUID *format* first, so an unedited copy stops with `Set Owner: "your-owner-id" is not
> a UUID` before a single row is written. That is the loud failure you want - replace it
> before the first run.

Two nodes hardcode the Supabase project ref and must be updated for a different project:

- `Store Application (RPC)` - `https://<ref>.supabase.co/rest/v1/rpc/store_application`
- `Upload Files to Bucket` - `https://<ref>.supabase.co/storage/v1/object/applicant-documents/...`

The routing agent's `Get many rows in Supabase` node is a Supabase integration node, not an
HTTP request, so it has no URL to edit: it reads the project from its `Supabase API`
credential. On import it shows no credential at all, because n8n never exports credentials.

---

## Publishing checklist

Before committing an export:

- [ ] No `apikey`, `Authorization`, or API-key values in any node. Use credentials.
- [ ] `owner_id` is a placeholder or documented, not a personal account id.
- [ ] The project ref in URLs is documented in `docs/setup.md`.
- [ ] You are comfortable making the screening prompt public — it is inside
      `Basic LLM Chain` in the parent workflow.

---

A printable, fill-in-the-blanks version of these steps is in
[`setup/runbook.md`](../setup/runbook.md).
