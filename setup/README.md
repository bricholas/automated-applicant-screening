# Setup

Getting the whole system running from nothing: database, document parsing, email pipeline,
then the dashboard.

A single file: [`runbook.md`](runbook.md), click by click, four phases.

Each phase is self-contained - read it top to bottom and you do not need anything else open
beside it.

## The four phases

| Phase | You end up with |
|---|---|
| 1. Supabase | The database, a login account, and four values later phases need |
| 2. LlamaParse | An API key that turns Word attachments into text |
| 3. n8n | The automation that reads email and saves applications |
| 4. Website | The dashboard you sign in to |

Each phase depends on the one before it. Doing them out of order is the most common way to
get stuck.

## Before you start

- A Supabase account
- An n8n account (Cloud or self-hosted)
- A LlamaParse account (only if applicants send Word documents)
- A Google account for the inbox that receives applications
- An API key for an LLM provider (Google Gemini in the reference workflow)
- Node.js 20 or newer
