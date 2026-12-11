'use client'

import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { EmptyState } from '@/components/ui/empty-state'
import { AlertCircle } from 'lucide-react'

/**
 * Screening decision donut.
 *
 * Changes from the previous pie chart:
 *  - a hole, so the overall total can live in the centre
 *  - one label per slice (the legend), not a leader-line label *and* a legend
 *  - the legend shows both the count and the share
 */

interface DecisionSlice {
  name: string
  value: number
  color: string
}

interface DecisionDonutProps {
  data: DecisionSlice[]
}

function DonutTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number }>
}) {
  if (!active || !payload?.length) return null

  return (
    <div className="bg-[#17191A] border border-[#353839] rounded-lg px-3 py-2 text-xs shadow-lg">
      <div className="text-[#A3A6A3] mb-0.5">{payload[0]?.name}</div>
      <div className="text-[#F1F2EF] font-semibold [font-variant-numeric:tabular-nums]">
        {payload[0]?.value}
      </div>
    </div>
  )
}

export function DecisionDonut({ data }: DecisionDonutProps) {
  const total = data.reduce((sum, d) => sum + d.value, 0)

  if (total === 0) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="No screening results yet"
        description="Decisions will appear here once applications have been screened."
      />
    )
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-[150px] h-[150px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={2}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip content={<DonutTooltip />} />
          </PieChart>
        </ResponsiveContainer>

        <div className="absolute inset-0 grid place-items-center pointer-events-none">
          <div className="text-center">
            <div className="text-2xl font-bold text-[#F1F2EF] leading-none [font-variant-numeric:tabular-nums]">
              {total}
            </div>
            <div className="text-[11px] text-[#A3A6A3] mt-1">Screened</div>
          </div>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {data.map((entry) => {
          const pct = total === 0 ? 0 : (entry.value / total) * 100
          return (
            <div key={entry.name} className="flex items-center gap-3">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ background: entry.color }}
              />
              <span className="text-sm text-[#F1F2EF] flex-1">
                {entry.name}
              </span>
              <span className="text-sm font-semibold text-[#F1F2EF] [font-variant-numeric:tabular-nums]">
                {entry.value}
              </span>
              <span className="text-xs text-[#A3A6A3] w-9 text-right [font-variant-numeric:tabular-nums]">
                {pct.toFixed(0)}%
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
