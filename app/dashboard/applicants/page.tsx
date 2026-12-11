import { unstable_rethrow } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Badge, getDecisionBadgeVariant, getStatusBadgeVariant } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/utils'
import Link from 'next/link'
import { Users } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'

interface Application {
  id: string
  created_at: string
  status: string
  applicant_name: string
  applicant_email: string
  job_title: string
  job_id: string
  job_deleted: boolean
  latest_decision: string | null
  latest_score: number | null
}

async function getApplications(): Promise<{ data: Application[] | null; error: string | null }> {
  try {
    const supabase = await createClient()

    const { data: applications, error: appsError } = await supabase
      .from('applications')
      .select(`
        id,
        created_at,
        status,
        applicants!inner(full_name, email),
        jobs!inner(id, title, deleted_at)
      `)
      .order('created_at', { ascending: false })
      .returns<Array<{
        id: string
        created_at: string
        status: string
        applicants: { full_name: string; email: string }
        jobs: { id: string; title: string; deleted_at: string | null }
      }>>()

    if (appsError) throw appsError

    if (!applications || applications.length === 0) {
      return { data: [], error: null }
    }

    // Get latest screening for each application
    const appIds = applications.map((app) => app.id)
    const { data: screenings, error: screenError } = await supabase
      .from('screening_runs')
      .select('application_id, decision, score, created_at')
      .in('application_id', appIds)
      .order('created_at', { ascending: false })
      .returns<Array<{
        application_id: string
        decision: string
        score: number | null
        created_at: string
      }>>()

    if (screenError) throw screenError

    // Map latest screening to each application
    const latestScreening = new Map<string, { decision: string; score: number | null }>()
    screenings?.forEach((run) => {
      if (!latestScreening.has(run.application_id)) {
        latestScreening.set(run.application_id, {
          decision: run.decision,
          score: run.score,
        })
      }
    })

    const apps: Application[] = applications.map((app) => {
      const screening = latestScreening.get(app.id)
      return {
        id: app.id,
        created_at: app.created_at,
        status: app.status,
        applicant_name: app.applicants.full_name,
        applicant_email: app.applicants.email,
        job_title: app.jobs.title,
        job_id: app.jobs.id,
        job_deleted: app.jobs.deleted_at !== null,
        latest_decision: screening?.decision || null,
        latest_score: screening?.score || null,
      }
    })

    return { data: apps, error: null }
  } catch (error) {
    unstable_rethrow(error)
    console.error('Applications fetch error:', error)
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to load applications',
    }
  }
}

export default async function ApplicantsPage() {
  const { data: applications, error } = await getApplications()

  if (error) {
    return (
      <div>
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Applicants</h1>
          <p className="text-[#A3A6A3]">Review applications and screening results</p>
        </div>
        <ErrorState message={error} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Applicants</h1>
        <p className="text-[#A3A6A3]">Review applications and screening results</p>
      </div>

      {applications && applications.length > 0 ? (
        <div className="bg-[#202223] rounded-lg border border-[#353839]">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#17191A]">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Applicant
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Job
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Applied
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Score
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Decision
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#353839]">
                {applications.map((app) => (
                  <tr key={app.id} className="hover:bg-[#27292A] transition-colors">
                    <td className="px-6 py-4">
                      <Link href={`/dashboard/applicants/${app.id}`} className="group">
                        <div className="text-sm font-medium text-[#F1F2EF] group-hover:text-[#D9FF63]">
                          {app.applicant_name}
                        </div>
                        <div className="text-sm text-[#A3A6A3]">{app.applicant_email}</div>
                      </Link>
                    </td>
                    <td className="px-6 py-4">
                      <Link
                        href={`/dashboard/jobs/${app.job_id}`}
                        className="text-sm text-[#F1F2EF] hover:text-[#A795FF]"
                      >
                        {app.job_title}
                      </Link>
                      {app.job_deleted && (
                        <span className="ml-2 text-[10px] uppercase tracking-wider text-amber-400">
                          archived
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-[#A3A6A3]">
                      {formatDateTime(app.created_at)}
                    </td>
                    <td className="px-6 py-4 text-sm text-[#F1F2EF]">
                      {app.latest_score !== null ? `${app.latest_score}%` : '—'}
                    </td>
                    <td className="px-6 py-4">
                      {app.latest_decision ? (
                        <Badge variant={getDecisionBadgeVariant(app.latest_decision)}>
                          {app.latest_decision}
                        </Badge>
                      ) : (
                        <Badge variant="default">Pending</Badge>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={getStatusBadgeVariant(app.status)}>
                        {app.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-[#202223] rounded-lg border border-[#353839] p-12">
          <EmptyState
            icon={Users}
            title="No applications yet"
            description="Applications will appear here once candidates apply to your job postings"
          />
        </div>
      )}
    </div>
  )
}
