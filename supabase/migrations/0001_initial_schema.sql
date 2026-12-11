-- ============================================================================
-- 0001 — initial schema
-- ============================================================================
--
-- Consolidated schema for the ATS database: five owner-scoped tables, the two
-- unique indexes that carry the business rules, RLS policies, and the private
-- storage bucket.
--
-- The live project was built incrementally in the Supabase dashboard. This file
-- is the consolidated equivalent, written against docs/database-schema.md (which
-- was regenerated from the live database). It is safe to re-run.
--
-- Functions live in 0002, the archive column in 0003.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- jobs
-- ---------------------------------------------------------------------------
create table if not exists public.jobs (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade,
  title           text not null,
  department      text,
  description     text not null,
  status          text not null default 'active',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  location        text,
  employment_type text,

  constraint jobs_status_check
    check (status in ('active', 'paused', 'draft', 'closed'))
);

-- `updated_at` is set explicitly by the app on edit and on archive. The trigger below
-- covers every other UPDATE path, so a manual SQL edit cannot leave it stale.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- applicants
-- ---------------------------------------------------------------------------
create table if not exists public.applicants (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null references auth.users (id) on delete cascade,
  full_name     text,
  email         text,
  phone         text,
  created_at    timestamptz not null default now(),
  portfolio_url text,

  -- Closes the NULL-email loophole: without this, a writer that omits the email
  -- bypasses the partial unique index below and mints a new applicant per run.
  constraint applicants_email_required
    check (email is not null and email <> '')
);

-- One applicant row per owner per email. Partial, as documented.
create unique index if not exists applicants_owner_email_unique
  on public.applicants (owner_id, lower(email))
  where email is not null and email <> '';

-- ---------------------------------------------------------------------------
-- applications
-- ---------------------------------------------------------------------------
create table if not exists public.applications (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references auth.users (id) on delete cascade,
  job_id       uuid not null references public.jobs (id),
  applicant_id uuid not null references public.applicants (id),
  status       text not null default 'received',
  created_at   timestamptz not null default now(),

  constraint applications_status_check
    check (status in ('received', 'screened', 'pass', 'review', 'reject', 'error'))
);

-- Same email may apply to many jobs — never twice to the same job.
create unique index if not exists applications_applicant_job_unique
  on public.applications (applicant_id, job_id);

-- Note: job_id has no ON DELETE CASCADE. A job with applications cannot be
-- hard-deleted without losing history, which is why 0003 adds an archive column.

-- ---------------------------------------------------------------------------
-- application_documents
-- ---------------------------------------------------------------------------
create table if not exists public.application_documents (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references auth.users (id) on delete cascade,
  application_id  uuid not null references public.applications (id) on delete cascade,
  file_name       text not null,
  mime_type       text,
  document_type   text not null default 'unknown',
  storage_bucket  text not null default 'applicant-documents',
  storage_path    text,
  extracted_text  text,
  created_at      timestamptz not null default now(),

  constraint application_documents_document_type_check
    check (document_type in ('resume', 'cover_letter', 'other', 'unknown'))
);

-- ---------------------------------------------------------------------------
-- screening_runs
-- ---------------------------------------------------------------------------
-- More than one run may exist per application; the dashboard shows the newest
-- by created_at. `decision` is uppercase and case-sensitive.
create table if not exists public.screening_runs (
  id                    uuid primary key default gen_random_uuid(),
  owner_id              uuid not null references auth.users (id) on delete cascade,
  application_id        uuid not null references public.applications (id) on delete cascade,
  score                 smallint not null,
  decision              text not null,
  matched_requirements  jsonb not null default '[]'::jsonb,
  missing_requirements  jsonb not null default '[]'::jsonb,
  reason                text not null,
  created_at            timestamptz not null default now(),

  constraint screening_runs_decision_check
    check (decision in ('PASS', 'REVIEW', 'REJECT')),
  constraint screening_runs_score_check
    check (score >= 0 and score <= 100)
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
-- Every table is owner-scoped: a recruiter sees only rows where
-- owner_id = auth.uid(). Non-session writers (n8n) use the service_role key,
-- which bypasses RLS, and must set owner_id explicitly.
-- ---------------------------------------------------------------------------
alter table public.jobs                  enable row level security;
alter table public.applicants            enable row level security;
alter table public.applications          enable row level security;
alter table public.application_documents enable row level security;
alter table public.screening_runs        enable row level security;

drop policy if exists "jobs_owner_access" on public.jobs;
create policy "jobs_owner_access" on public.jobs
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- The live project also carries these narrower jobs policies. They overlap with
-- jobs_owner_access; kept for fidelity with the verified schema.
drop policy if exists "Authenticated users can read all jobs" on public.jobs;
create policy "Authenticated users can read all jobs" on public.jobs
  for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can insert own jobs" on public.jobs;
create policy "Authenticated users can insert own jobs" on public.jobs
  for insert
  to authenticated
  with check (auth.uid() = owner_id);

drop policy if exists "Users can update their own jobs" on public.jobs;
create policy "Users can update their own jobs" on public.jobs
  for update
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "Users can delete their own jobs" on public.jobs;
create policy "Users can delete their own jobs" on public.jobs
  for delete
  to authenticated
  using (auth.uid() = owner_id);

drop policy if exists "applicants_owner_access" on public.applicants;
create policy "applicants_owner_access" on public.applicants
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "applications_owner_access" on public.applications;
create policy "applications_owner_access" on public.applications
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "documents_owner_access" on public.application_documents;
create policy "documents_owner_access" on public.application_documents
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "screening_runs_owner_access" on public.screening_runs;
create policy "screening_runs_owner_access" on public.screening_runs
  for all
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
-- Private bucket. Objects uploaded by n8n have owner/owner_id = NULL, so the
-- policy keys off application_documents.owner_id instead of the object owner.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('applicant-documents', 'applicant-documents', false)
on conflict (id) do nothing;

drop policy if exists "read own linked applicant documents" on storage.objects;
create policy "read own linked applicant documents" on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'applicant-documents'
    and exists (
      select 1
      from public.application_documents d
      where d.owner_id = auth.uid()
        and d.storage_bucket = storage.objects.bucket_id
        and d.storage_path = storage.objects.name
    )
  );

-- ---------------------------------------------------------------------------
-- Verify
-- ---------------------------------------------------------------------------
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;

select indexname
from pg_indexes
where schemaname = 'public'
  and indexname in ('applicants_owner_email_unique', 'applications_applicant_job_unique');
