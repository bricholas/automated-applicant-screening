import Link from 'next/link'
import { Inbox, ArrowUpRight } from 'lucide-react'
import { Badge, getDecisionBadgeVariant } from '@/components/ui/badge'
import { EmptyState } from '@/components/ui/empty-state'
import { ErrorState } from '@/components/ui/error-state'
import { formatDateTime } from '@/lib/utils'
import type { RecentApplication } from '@/lib/dashboard/overview'

interface RecentApplicationsTableProps {
  applications: RecentApplication[]
  error: string | null
}

export function RecentApplicationsTable({
  applications,
  error,
}: RecentApplicationsTableProps) {
  return (
    <div className="bg-[#202223] rounded-lg border border-[#353839]">
      <div className="flex items-center justify-between p-5 border-b border-[#353839]">
        <div>
          <h2 className="text-base font-semibold text-[#F1F2EF]">
            Recent applications
          </h2>
          <p className="text-xs text-[#A3A6A3] mt-0.5">
            The latest candidates to come through
          </p>
        </div>
        <Link
          href="/dashboard/applicants"
          className="inline-flex items-center gap-1 text-sm text-[#A3A6A3] hover:text-[#D9FF63] transition-colors"
        >
          View all
          <ArrowUpRight size={14} />
        </Link>
      </div>

      {error ? (
        <div className="p-5">
          <ErrorState title="Failed to load applications" message={error} />
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No applications yet"
          description="Applications will appear here as soon as they arrive."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#353839]">
                {['Applicant', 'Job', 'Applied', 'Score', 'Decision'].map(
                  (heading) => (
                    <th
                      key={heading}
                      className="px-5 py-3 text-left text-[11px] font-semibold text-[#A3A6A3] uppercase tracking-wider"
                    >
                      {heading}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#353839]">
              {applications.map((app) => (
                <tr
                  key={app.id}
                  className="hover:bg-[#27292A] transition-colors"
                >
                  <td className="px-5 py-3.5">
                    <Link
                      href={`/dashboard/applicants/${app.id}`}
                      className="group block"
                    >
                      <div className="text-sm font-medium text-[#F1F2EF] group-hover:text-[#D9FF63] transition-colors">
                        {app.applicant_name}
                      </div>
                      <div className="text-xs text-[#A3A6A3]">
                        {app.applicant_email}
                      </div>
                    </Link>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-[#F1F2EF]">
                    {app.job_title}
                  </td>
                  <td className="px-5 py-3.5 text-sm text-[#A3A6A3] whitespace-nowrap">
                    {formatDateTime(app.created_at)}
                  </td>
                  <td className="px-5 py-3.5 text-sm text-[#F1F2EF] [font-variant-numeric:tabular-nums]">
                    {app.latest_score === null ? '—' : `${app.latest_score}%`}
                  </td>
                  <td className="px-5 py-3.5">
                    {app.latest_decision ? (
                      <Badge
                        variant={getDecisionBadgeVariant(app.latest_decision)}
                      >
                        {app.latest_decision}
                      </Badge>
                    ) : (
                      <Badge variant="default">Pending</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
