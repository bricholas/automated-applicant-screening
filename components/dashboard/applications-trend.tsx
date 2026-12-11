'use client'

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { EmptyState } from '@/components/ui/empty-state'
import { TrendingUp } from 'lucide-react'

/**
 * Applications over time.
 *
 * Deliberately an area chart, not a line-with-dots: `dashboard_stats()` returns
 * a zero-filled 30-day series, so the shape is continuous and a curve reads
 * better than isolated points. Dots are suppressed on purpose — at this volume
 * a dot on every day is noise, and a lone dot floating on empty grid lines was
 * exactly what made the old chart look broken.
 */

interface TrendPoint {
  date: string
  count: number
}

interface ApplicationsTrendProps {
  data: TrendPoint[]
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ value?: number }>
  label?: string
}) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-[#17191A] border border-[#353839] rounded-lg px-3 py-2 text-xs shadow-lg">
      <div className="text-[#A3A6A3] mb-0.5">{label}</div>
      <div className="text-[#F1F2EF] font-semibold [font-variant-numeric:tabular-nums]">
        {payload[0]?.value} application{payload[0]?.value === 1 ? '' : 's'}
      </div>
    </div>
  )
}

export function ApplicationsTrend({ data }: ApplicationsTrendProps) {
  const hasAny = data.some((d) => d.count > 0)

  if (!hasAny) {
    return (
      <EmptyState
        icon={TrendingUp}
        title="No applications in the last 30 days"
        description="Daily application volume will appear here as candidates apply."
      />
    )
  }

  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D9FF63" stopOpacity={0.28} />
            <stop offset="100%" stopColor="#D9FF63" stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid strokeDasharray="3 3" stroke="#2c2f30" vertical={false} />
        <XAxis
          dataKey="date"
          stroke="#5c6162"
          tick={{ fontSize: 11, fill: '#A3A6A3' }}
          tickLine={false}
          axisLine={{ stroke: '#353839' }}
          // 30 ticks would overlap; show roughly one label per week.
          interval={Math.max(Math.floor(data.length / 6) - 1, 0)}
        />
        <YAxis
          stroke="#5c6162"
          tick={{ fontSize: 11, fill: '#A3A6A3' }}
          tickLine={false}
          axisLine={false}
          allowDecimals={false}
          width={44}
        />
        <Tooltip content={<TrendTooltip />} cursor={{ stroke: '#353839' }} />
        <Area
          type="monotone"
          dataKey="count"
          stroke="#D9FF63"
          strokeWidth={2}
          fill="url(#trendFill)"
          dot={false}
          activeDot={{ r: 4, fill: '#D9FF63', stroke: '#17191A', strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
