import Link from 'next/link'
import {
  FileText,
  Clock,
  CheckCircle,
  Briefcase,
  TrendingUp,
  CalendarDays,
  Gauge,
  Users,
  BarChart3,
  ArrowUpRight,
} from 'lucide-react'
import { KpiCard } from '@/components/ui/kpi-card'
import { StatStrip } from '@/components/dashboard/stat-strip'
import { BarList } from '@/components/dashboard/bar-list'
import { ApplicationsTrend } from '@/components/dashboard/applications-trend'
import { DecisionDonut } from '@/components/dashboard/decision-donut'
import { RecentApplicationsTable } from '@/components/dashboard/recent-applications-table'
import { ErrorState } from '@/components/ui/error-state'
import { getOverview, getRecentApplications } from '@/lib/dashboard/overview'
import { formatDate } from '@/lib/utils'

/** Whole-number percentage, guarded against a zero denominator. */
function share(part: number, whole: number): string {
  if (whole === 0) return 'No applications yet'
  return `${Math.round((part / whole) * 100)}% of all applications`
}

export default async function DashboardPage() {
  const [overviewResult, recentResult] = await Promise.all([
    getOverview(),
    getRecentApplications(),
  ])

  if (overviewResult.error || !overviewResult.data) {
    return (
      <ErrorState
        title="Dashboard unavailable"
        message={overviewResult.error ?? 'Failed to load dashboard statistics'}
      />
    )
  }

  const { stats, overTime, byJob } = overviewResult.data

  const decisionBreakdown = [
    { name: 'Pass', value: stats.pass, color: '#D9FF63' },
    { name: 'Review', value: stats.review, color: '#FFA500' },
    { name: 'Reject', value: stats.reject, color: '#FF6B6B' },
  ]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Overview</h1>
          <p className="text-sm text-[#A3A6A3]">
            Your recruitment pipeline at a glance
          </p>
        </div>
        <Link
          href="/dashboard/applicants"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#17191A] bg-[#D9FF63] rounded-lg px-3.5 py-2 hover:bg-[#c9ef53] transition-colors shrink-0"
        >
          All applicants
          <ArrowUpRight size={15} />
        </Link>
      </div>

      {/* Lead metrics — four, not six: the eye needs somewhere to start. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Applications"
          value={stats.total}
          icon={FileText}
          tone="lime"
          foot={
            stats.total === 0
              ? 'Nothing received yet'
              : `${stats.last30Days} in the last 30 days`
          }
        />
        <KpiCard
          label="Awaiting Review"
          value={stats.awaiting}
          icon={Clock}
          tone="neutral"
          foot={share(stats.awaiting, stats.total)}
        />
        <KpiCard
          label="Screened"
          value={stats.pass + stats.review + stats.reject}
          icon={CheckCircle}
          tone="violet"
          foot={share(
            stats.pass + stats.review + stats.reject,
            stats.total
          )}
        />
        <KpiCard
          label="Active Jobs"
          value={stats.activeJobs}
          icon={Briefcase}
          tone="neutral"
          foot={
            stats.totalJobs === stats.activeJobs
              ? `${stats.totalJobs} total`
              : `${stats.totalJobs - stats.activeJobs} inactive`
          }
        />
      </div>

      {/* Context that doesn't warrant a card of its own. */}
      <StatStrip
        items={[
          { icon: TrendingUp, label: 'Today', value: stats.today },
          { icon: CalendarDays, label: 'Last 7 days', value: stats.last7Days },
          { icon: Users, label: 'Applicants', value: stats.applicants },
          {
            icon: Gauge,
            label: 'Average score',
            value: stats.avgScore === null ? '—' : `${stats.avgScore}%`,
          },
          {
            icon: CalendarDays,
            label: 'Tracking since',
            value: stats.firstApplicationAt
              ? formatDate(stats.firstApplicationAt)
              : '—',
          },
        ]}
      />

      {/* Asymmetric grid — a wide trend next to a compact donut reads with
          more rhythm than two equal halves. */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#202223] rounded-lg border border-[#353839] p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F1F2EF]">
              Applications over time
            </h2>
            <p className="text-xs text-[#A3A6A3] mt-0.5">Last 30 days</p>
          </div>
          <ApplicationsTrend data={overTime} />
        </div>

        <div className="bg-[#202223] rounded-lg border border-[#353839] p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F1F2EF]">
              Screening decisions
            </h2>
            <p className="text-xs text-[#A3A6A3] mt-0.5">
              Latest run per application
            </p>
          </div>
          <DecisionDonut data={decisionBreakdown} />
        </div>
      </div>

      {/* Applications by job — a bar list, not a rotated bar chart. */}
      <div className="bg-[#202223] rounded-lg border border-[#353839] p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[#F1F2EF]">
            Applications by job
          </h2>
          <p className="text-xs text-[#A3A6A3] mt-0.5">
            Roles ranked by volume
          </p>
        </div>
        <BarList
          items={byJob.map((j) => ({ name: j.title, value: j.count }))}
          icon={BarChart3}
          emptyTitle="No applications yet"
          emptyText="Once candidates apply, your busiest roles will rank here."
          color="#A795FF"
        />
      </div>

      <RecentApplicationsTable
        applications={recentResult.data ?? []}
        error={recentResult.error}
      />
    </div>
  )
}
