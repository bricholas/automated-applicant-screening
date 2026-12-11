import { createClient } from '@/lib/supabase/server'
import { unstable_rethrow } from 'next/navigation'

/**
 * Shape returned by the `dashboard_stats()` RPC.
 * Every count is computed in SQL — nothing is de-duplicated in JS.
 */
export interface OverviewStats {
  total: number
  awaiting: number
  pass: number
  review: number
  reject: number
  today: number
  last7Days: number
  last30Days: number
  activeJobs: number
  totalJobs: number
  applicants: number
  avgScore: number | null
  firstApplicationAt: string | null
}

export interface OverviewPoint {
  date: string
  count: number
}

export interface OverviewJob {
  title: string
  count: number
}

export interface OverviewData {
  stats: OverviewStats
  overTime: OverviewPoint[]
  byJob: OverviewJob[]
}

export interface RecentApplication {
  id: string
  created_at: string
  applicant_name: string
  applicant_email: string
  job_title: string
  latest_decision: string | null
  latest_score: number | null
}

const EMPTY_STATS: OverviewStats = {
  total: 0,
  awaiting: 0,
  pass: 0,
  review: 0,
  reject: 0,
  today: 0,
  last7Days: 0,
  last30Days: 0,
  activeJobs: 0,
  totalJobs: 0,
  applicants: 0,
  avgScore: null,
  firstApplicationAt: null,
}

/**
 * One round-trip for every overview number.
 *
 * The RPC is SECURITY INVOKER, so RLS still scopes the result to the signed-in
 * recruiter — it is not a privileged back door.
 */
export async function getOverview(): Promise<{
  data: OverviewData | null
  error: string | null
}> {
  try {
    const supabase = await createClient()

    const { data, error } = await supabase.rpc('dashboard_stats')

    if (error) throw error

    const payload = data as unknown as OverviewData | null

    if (!payload || !payload.stats) {
      // The function exists but returned nothing — treat as an empty dashboard
      // rather than an error, so a brand-new account still renders.
      return {
        data: { stats: EMPTY_STATS, overTime: [], byJob: [] },
        error: null,
      }
    }

    return {
      data: {
        stats: { ...EMPTY_STATS, ...payload.stats },
        overTime: payload.overTime ?? [],
        byJob: payload.byJob ?? [],
      },
      error: null,
    }
  } catch (error) {
    // `createClient()` calls `cookies()`, which throws internally during the
    // static-render pass. That is a control-flow signal for Next.js, not a
    // failure — swallowing it makes the route look broken and hides the real
    // cause. Re-throw before logging anything.
    unstable_rethrow(error)
    console.error('Overview stats error:', error)
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : 'Failed to load dashboard statistics',
    }
  }
}

/**
 * The most recent applications, with each one's *latest* screening result.
 *
 * A subquery on `screening_runs` rather than a second round-trip plus a JS
 * de-duplication pass.
 */
export async function getRecentApplications(): Promise<{
  data: RecentApplication[] | null
  error: string | null
}> {
  try {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('applications')
      .select(
        `
        id,
        created_at,
        applicants!inner(full_name, email),
        jobs!inner(title),
        screening_runs(decision, score, created_at)
      `
      )
      .order('created_at', { ascending: false })
      .limit(8)
      .returns<
        Array<{
          id: string
          created_at: string
          applicants: { full_name: string | null; email: string | null }
          jobs: { title: string }
          screening_runs: Array<{
            decision: string
            score: number | null
            created_at: string
          }>
        }>
      >()

    if (error) throw error

    const recent: RecentApplication[] = (data ?? []).map((app) => {
      // Newest first, so the head of the list is the run we want to show.
      const latest = [...(app.screening_runs ?? [])].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      )[0]

      return {
        id: app.id,
        created_at: app.created_at,
        applicant_name: app.applicants.full_name ?? 'Unknown applicant',
        applicant_email: app.applicants.email ?? '',
        job_title: app.jobs.title,
        latest_decision: latest?.decision ?? null,
        latest_score: latest?.score ?? null,
      }
    })

    return { data: recent, error: null }
  } catch (error) {
    // See the note in getOverview(): `cookies()` throws a framework signal that
    // must reach Next.js, not be converted into an empty dashboard.
    unstable_rethrow(error)
    console.error('Recent applications error:', error)
    return {
      data: null,
      error:
        error instanceof Error
          ? error.message
          : 'Failed to load recent applications',
    }
  }
}
