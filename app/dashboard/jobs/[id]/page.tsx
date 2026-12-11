import { createClient } from '@/lib/supabase/server'
import { notFound, unstable_rethrow } from 'next/navigation'
import { Badge, getStatusBadgeVariant, getDecisionBadgeVariant } from '@/components/ui/badge'
import { formatDate, formatDateTime } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, Briefcase, Pencil } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { DeleteJobButton } from '@/components/jobs/delete-job-button'

interface JobApplication {
  id: string
  created_at: string
  applicant_name: string
  applicant_email: string
  status: string
  latest_decision: string | null
  latest_score: number | null
}

async function getJob(id: string): Promise<{
  id: string
  created_at: string
  owner_id: string
  title: string
  department: string | null
  location: string | null
  employment_type: string | null
  description: string | null
  status: string
  deleted_at: string | null
} | null> {
  const supabase = await createClient()

  const { data: job, error } = await supabase
    .from('jobs')
    .select('*')
    .eq('id', id)
    .single()

  if (error) {
    console.error('Job fetch error:', error)
    return null
  }

  if (!job) {
    console.error('Job not found for id:', id)
    return null
  }

  return job
}

async function getJobApplications(jobId: string): Promise<{ data: JobApplication[] | null; error: string | null }> {
  try {
    const supabase = await createClient()

    const { data: applications, error: appsError } = await supabase
      .from('applications')
      .select(`
        id,
        created_at,
        status,
        applicants!inner(full_name, email)
      `)
      .eq('job_id', jobId)
      .order('created_at', { ascending: false })
      .returns<Array<{
        id: string
        created_at: string
        status: string
        applicants: { full_name: string; email: string }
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

    const jobApps: JobApplication[] = applications.map((app) => {
      const screening = latestScreening.get(app.id)
      return {
        id: app.id,
        created_at: app.created_at,
        applicant_name: app.applicants.full_name,
        applicant_email: app.applicants.email,
        status: app.status,
        latest_decision: screening?.decision || null,
        latest_score: screening?.score || null,
      }
    })

    return { data: jobApps, error: null }
  } catch (error) {
    unstable_rethrow(error)
    console.error('Job applications error:', error)
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to load applications',
    }
  }
}

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const jobData = await getJob(id)

  if (!jobData) {
    notFound()
  }

  const job = jobData
  const { data: applications, error } = await getJobApplications(id)

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/jobs"
          className="inline-flex items-center gap-2 text-sm text-[#A3A6A3] hover:text-[#F1F2EF] mb-4"
        >
          <ArrowLeft size={16} />
          Back to Jobs
        </Link>
        {job.deleted_at && (
          <div className="mb-4 rounded-lg border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-400">
            This posting was deleted on {formatDate(job.deleted_at)}. Its applications are kept as
            archived records — screening results and extracted document text remain, but downloadable
            originals are hidden.
          </div>
        )}
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-[#F1F2EF] mb-2">{job.title}</h1>
            <div className="flex items-center gap-3 text-sm text-[#A3A6A3]">
              {job.department && <span>{job.department}</span>}
              {job.location && <span>• {job.location}</span>}
              {job.employment_type && <span>• {job.employment_type}</span>}
            </div>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {job.deleted_at ? (
              <Badge variant="warning">archived</Badge>
            ) : (
              <Badge variant={getStatusBadgeVariant(job.status)}>{job.status}</Badge>
            )}
            {!job.deleted_at && (
              <>
                <Link
                  href={`/dashboard/jobs/${job.id}/edit`}
                  className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium bg-[#27292A] text-[#F1F2EF] rounded-lg hover:bg-[#353839] transition-colors"
                >
                  <Pencil size={16} />
                  Edit
                </Link>
                <DeleteJobButton jobId={job.id} applicationCount={applications?.length ?? 0} />
              </>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {job.description && (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <h2 className="text-lg font-semibold text-[#F1F2EF] mb-4">Description</h2>
              <p className="text-[#A3A6A3] whitespace-pre-wrap">{job.description}</p>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
            <h2 className="text-lg font-semibold text-[#F1F2EF] mb-4">Details</h2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-[#A3A6A3] mb-1">Created</dt>
                <dd className="text-[#F1F2EF]">{formatDate(job.created_at)}</dd>
              </div>
              {job.employment_type && (
                <div>
                  <dt className="text-[#A3A6A3] mb-1">Employment Type</dt>
                  <dd className="text-[#F1F2EF]">{job.employment_type}</dd>
                </div>
              )}
              <div>
                <dt className="text-[#A3A6A3] mb-1">Total Applications</dt>
                <dd className="text-[#F1F2EF] font-semibold">{applications?.length || 0}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <div className="bg-[#202223] rounded-lg border border-[#353839]">
        <div className="p-6 border-b border-[#353839]">
          <h2 className="text-lg font-semibold text-[#F1F2EF]">Applications</h2>
        </div>
        {error ? (
          <div className="p-6">
            <ErrorState title="Failed to load" message={error} />
          </div>
        ) : applications && applications.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#17191A]">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Applicant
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
        ) : (
          <div className="p-6">
            <EmptyState
              icon={Briefcase}
              title="No applications yet"
              description="Applications for this job will appear here once candidates apply"
            />
          </div>
        )}
      </div>
    </div>
  )
}
