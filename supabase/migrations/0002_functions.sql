-- ============================================================================
-- 0002 — functions
-- ============================================================================
--
-- Dumped from the live project with pg_get_functiondef().
--
--   store_application  — the only writer. One transaction: upsert applicant,
--                        insert application, screening run, document rows.
--   dashboard_stats    — the overview's only read. SECURITY INVOKER, so RLS
--                        still scopes it to the signed-in recruiter.
--
-- Run after 0001. 0004 replaces dashboard_stats so archived jobs stop counting.
-- ============================================================================

create or replace function public.store_application(
  p_owner_id  uuid,
  p_job_id    uuid,
  p_applicant jsonb,
  p_screening jsonb,
  p_documents jsonb,
  p_status    text default 'screened'
) returns jsonb
language plpgsql
security invoker
as $function$
declare
  v_email          text;
  v_applicant_id   uuid;
  v_application_id uuid;
begin
  v_applicant_id   := null;
  v_application_id := null;

  v_email := nullif(lower(trim(p_applicant->>'email')), '');

  if v_email is null then
    raise exception 'store_application: applicant email is required';
  end if;

  -- 1) One applicant row per (owner, email). Reuse it when they come back.
  insert into public.applicants (owner_id, full_name, email, phone, portfolio_url)
  values (
    p_owner_id,
    nullif(trim(p_applicant->>'full_name'), ''),
    v_email,
    nullif(trim(p_applicant->>'phone'), ''),
    nullif(trim(p_applicant->>'portfolio_url'), '')
  )
  on conflict (owner_id, lower(email)) where email is not null and email <> ''
  do update set
    full_name     = coalesce(excluded.full_name,     public.applicants.full_name),
    phone         = coalesce(excluded.phone,         public.applicants.phone),
    portfolio_url = coalesce(excluded.portfolio_url, public.applicants.portfolio_url)
  returning id into v_applicant_id;

  -- 2) Rule: one application per (applicant, job). Race-safe.
  insert into public.applications (owner_id, job_id, applicant_id, status)
  values (p_owner_id, p_job_id, v_applicant_id, coalesce(nullif(p_status, ''), 'screened'))
  on conflict (applicant_id, job_id) do nothing
  returning id into v_application_id;

  if v_application_id is null then
    select id into v_application_id
    from public.applications
    where applicant_id = v_applicant_id and job_id = p_job_id;

    return jsonb_build_object(
      'created',        false,
      'reason',         'already_applied_to_this_job',
      'applicant_id',   v_applicant_id,
      'application_id', v_application_id
    );
  end if;

  -- 3) Screening run + documents (same transaction).
  insert into public.screening_runs (
    owner_id, application_id, score, decision,
    matched_requirements, missing_requirements, reason
  ) values (
    p_owner_id,
    v_application_id,
    coalesce(round((p_screening->>'score')::numeric), 0)::smallint,
    coalesce(nullif(upper(p_screening->>'decision'), ''), 'REVIEW'),
    coalesce(p_screening->'matched_requirements', '[]'::jsonb),
    coalesce(p_screening->'missing_requirements', '[]'::jsonb),
    coalesce(p_screening->>'reason', '')
  );

  insert into public.application_documents (
    owner_id, application_id, document_type, file_name, mime_type,
    storage_bucket, storage_path, extracted_text
  )
  select
    p_owner_id,
    v_application_id,
    coalesce(nullif(d->>'document_type', ''), 'unknown'),
    coalesce(nullif(d->>'file_name', ''), 'document'),
    nullif(d->>'mime_type', ''),
    coalesce(nullif(d->>'storage_bucket', ''), 'applicant-documents'),
    nullif(d->>'storage_path', ''),
    d->>'extracted_text'
  from jsonb_array_elements(coalesce(p_documents, '[]'::jsonb)) as d;

  return jsonb_build_object(
    'created',        true,
    'reason',         'created',
    'applicant_id',   v_applicant_id,
    'application_id', v_application_id
  );
end;
$function$;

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
-- Verify
-- ---------------------------------------------------------------------------
-- Both functions must report security_definer = false. If it is true, the RPC
-- would run with the definer's rights and RLS would no longer scope the rows.
-- dashboard_stats is replaced again by 0004; re-run this check after that file.

select p.proname,
       pg_get_function_identity_arguments(p.oid) as arguments,
       p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('store_application', 'dashboard_stats')
order by p.proname;