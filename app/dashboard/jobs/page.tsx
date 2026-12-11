import { unstable_rethrow } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Badge, getStatusBadgeVariant } from '@/components/ui/badge'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'
import { Plus, Briefcase } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'

interface Job {
  id: string
  created_at: string
  title: string
  department: string | null
  status: string
  application_count: number
}

async function getJobs(): Promise<{ data: Job[] | null; error: string | null }> {
  try {
    const supabase = await createClient()

    const { data: jobs, error: jobsError } = await supabase
      .from('jobs')
      .select('id, created_at, title, department, status')
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .returns<Array<{
        id: string
        created_at: string
        title: string
        department: string | null
        status: string
      }>>()

    if (jobsError) throw jobsError

    if (!jobs || jobs.length === 0) {
      return { data: [], error: null }
    }

    // Get application counts for each job
    const jobIds = jobs.map((job) => job.id)
    const { data: appCounts, error: countError } = await supabase
      .from('applications')
      .select('job_id')
      .in('job_id', jobIds)
      .returns<Array<{ job_id: string }>>()

    if (countError) throw countError

    // Count applications per job
    const countMap = new Map<string, number>()
    appCounts?.forEach((app) => {
      countMap.set(app.job_id, (countMap.get(app.job_id) || 0) + 1)
    })

    const jobsWithCounts: Job[] = jobs.map((job) => ({
      id: job.id,
      created_at: job.created_at,
      title: job.title,
      department: job.department,
      status: job.status,
      application_count: countMap.get(job.id) || 0,
    }))

    return { data: jobsWithCounts, error: null }
  } catch (error) {
    unstable_rethrow(error)
    console.error('Jobs fetch error:', error)
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to load jobs',
    }
  }
}

export default async function JobsPage() {
  const { data: jobs, error } = await getJobs()

  if (error) {
    return (
      <div>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Jobs</h1>
            <p className="text-[#A3A6A3]">Manage job postings and track applications</p>
          </div>
        </div>
        <ErrorState message={error} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Jobs</h1>
          <p className="text-[#A3A6A3]">Manage job postings and track applications</p>
        </div>
        <Link
          href="/dashboard/jobs/new"
          className="flex items-center gap-2 px-4 py-2 bg-[#D9FF63] text-[#17191A] font-medium rounded-lg hover:bg-[#c9ef53] transition-colors"
        >
          <Plus size={20} />
          Create Job
        </Link>
      </div>

      {jobs && jobs.length > 0 ? (
        <div className="bg-[#202223] rounded-lg border border-[#353839]">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-[#17191A]">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Job Title
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Department
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Applications
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-[#A3A6A3] uppercase tracking-wider">
                    Created
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#353839]">
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-[#27292A] transition-colors">
                    <td className="px-6 py-4">
                      <Link
                        href={`/dashboard/jobs/${job.id}`}
                        className="text-sm font-medium text-[#F1F2EF] hover:text-[#D9FF63]"
                      >
                        {job.title}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-sm text-[#A3A6A3]">
                      {job.department || '—'}
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={getStatusBadgeVariant(job.status)}>
                        {job.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-sm text-[#F1F2EF]">
                      {job.application_count}
                    </td>
                    <td className="px-6 py-4 text-sm text-[#A3A6A3]">
                      {formatDate(job.created_at)}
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
            icon={Briefcase}
            title="No jobs yet"
            description="Create your first job posting to start receiving applications"
            action={{
              label: 'Create Job',
              href: '/dashboard/jobs/new',
            }}
          />
        </div>
      )}
    </div>
  )
}
