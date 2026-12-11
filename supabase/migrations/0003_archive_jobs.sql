-- ============================================================================
-- Soft delete for jobs
-- ============================================================================
--
-- WHY
-- ---
-- A job that has applications cannot be hard-deleted: applications.job_id is
-- NOT NULL and references jobs(id) with no ON DELETE CASCADE. Hard-deleting
-- would either fail or (with cascade) destroy every applicant's screening
-- history and document rows.
--
-- Archiving instead:
--   * hides the posting from the Jobs list
--   * sets status = closed, so the email router no longer sees it as active
--   * leaves applications, documents and screening runs untouched, so the
--     job title still resolves through the existing join
--
-- Run in the Supabase SQL editor. Safe to re-run.
-- ============================================================================

alter table public.jobs
  add column if not exists deleted_at timestamptz;

comment on column public.jobs.deleted_at is
  'Archive marker. Non-null = archived: excluded from the Jobs list and from the email router (status is also set to closed). Applications, documents and screening runs are retained.';

-- Supports the Jobs list query: owner-scoped, newest first, excluding archived.
create index if not exists jobs_owner_visible_idx
  on public.jobs (owner_id, created_at desc)
  where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Verify
-- ---------------------------------------------------------------------------

select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'jobs'
  and column_name = 'deleted_at';

select indexname, indexdef
from pg_indexes
where schemaname = 'public' and tablename = 'jobs';

-- ============================================================================
-- NEXT: 0004
-- ============================================================================
--
-- dashboard_stats() still counts archived jobs until 0004 replaces it. This file
-- deliberately leaves the function alone, so the two steps stay separate and
-- independently re-runnable. Apply 0004 immediately after this one.
-- ============================================================================
