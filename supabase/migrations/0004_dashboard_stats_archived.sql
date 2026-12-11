-- ============================================================================
-- 0004 — exclude archived jobs from dashboard_stats()
-- ============================================================================
--
-- 0003 adds jobs.deleted_at. Without this patch the overview still counts
-- archived postings in totalJobs, and still ranks them in "Applications by job".
--
-- Two changes, nothing else:
--   * job_counts  — where deleted_at is null
--   * by_job      — where j.deleted_at is null
--
-- activeJobs was already correct: archiving sets status = 'closed', and that
-- count filters on status = 'active'.
--
-- Applications belonging to an archived job still count in every application
-- metric (total, pass, review, reject, awaiting). They are history; the posting
-- is not. Remove the `deleted_at is null` lines if you would rather see archived
-- roles in the bar list too.
-- ============================================================================

create or replace function public.dashboard_stats()
returns jsonb
language sql
stable
security invoker
set search_path to 'public'
as $function$
with
latest as (
  select distinct on (application_id)
    application_id, decision, score
  from public.screening_runs
  order by application_id, created_at desc
),
per_application as (
  select a.id, a.created_at, a.status, l.decision, l.score
  from public.applications a
  left join latest l on l.application_id = a.id
),
totals as (
  select
    count(*)::int as total,
    count(*) filter (where decision is null)::int as awaiting,
    count(*) filter (where decision = 'PASS')::int as pass,
    count(*) filter (where decision = 'REVIEW')::int as review,
    count(*) filter (where decision = 'REJECT')::int as reject,
    count(*) filter (where created_at >= now() - interval '1 day')::int as today,
    count(*) filter (where created_at >= now() - interval '7 days')::int as last_7_days,
    count(*) filter (where created_at >= now() - interval '30 days')::int as last_30_days,
    min(created_at) as first_application_at,
    round(avg(score) filter (where score is not null))::int as avg_score
  from per_application
),
job_counts as (
  select
    count(*) filter (where status = 'active')::int as active_jobs,
    count(*)::int as total_jobs
  from public.jobs
  where deleted_at is null
),
applicant_counts as (
  select count(*)::int as applicants from public.applicants
),
daily as (
  select
    to_char(day, 'YYYY-MM-DD') as date,
    count(a.id)::int as count
  from generate_series(
         date_trunc('day', now()) - interval '29 days',
         date_trunc('day', now()),
         interval '1 day'
       ) as day
  left join public.applications a
    on date_trunc('day', a.created_at) = day
  group by day
  order by day
),
by_job as (
  select j.title, count(a.id)::int as count
  from public.jobs j
  join public.applications a on a.job_id = j.id
  where j.deleted_at is null
  group by j.title
  order by count desc, j.title asc
  limit 8
)
select jsonb_build_object(
  'stats', jsonb_build_object(
    'total', t.total, 'awaiting', t.awaiting,
    'pass', t.pass, 'review', t.review, 'reject', t.reject,
    'today', t.today, 'last7Days', t.last_7_days, 'last30Days', t.last_30_days,
    'activeJobs', jc.active_jobs, 'totalJobs', jc.total_jobs,
    'applicants', ac.applicants, 'avgScore', t.avg_score,
    'firstApplicationAt', t.first_application_at
  ),
  'overTime', coalesce((select jsonb_agg(jsonb_build_object('date', date, 'count', count)) from daily), '[]'::jsonb),
  'byJob', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'count', count)) from by_job), '[]'::jsonb)
)
from totals t, job_counts jc, applicant_counts ac;
$function$;

-- ---------------------------------------------------------------------------
-- Verify: totalJobs should drop by the number of archived postings.
-- ---------------------------------------------------------------------------
select
  (dashboard_stats()->'stats'->>'totalJobs')::int as total_jobs,
  (dashboard_stats()->'stats'->>'activeJobs')::int as active_jobs,
  (select count(*) from public.jobs where deleted_at is not null) as archived_jobs;
