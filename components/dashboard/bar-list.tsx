import { LucideIcon } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'

/**
 * Horizontal bar list.
 *
 * Used instead of a bar chart for "applications by job" because job titles are
 * long and free-form — rotated x-axis labels collide and force a fixed height.
 * Plain CSS bars stay readable at any title length.
 */

interface BarListItem {
  name: string
  value: number
}

interface BarListProps {
  items: BarListItem[]
  icon: LucideIcon
  emptyTitle: string
  emptyText: string
  /** Bar colour; defaults to the lime accent. */
  color?: string
  limit?: number
}

export function BarList({
  items,
  icon,
  emptyTitle,
  emptyText,
  color = '#D9FF63',
  limit = 6,
}: BarListProps) {
  if (items.length === 0) {
    return <EmptyState icon={icon} title={emptyTitle} description={emptyText} />
  }

  const shown = items.slice(0, limit)
  const rest = items.slice(limit)
  const max = Math.max(...shown.map((i) => i.value), 1)

  return (
    <div className="space-y-3.5">
      {shown.map((item) => (
        <div key={item.name}>
          <div className="flex items-baseline justify-between gap-3 mb-1.5">
            <span
              className="text-sm text-[#F1F2EF] truncate"
              title={item.name}
            >
              {item.name}
            </span>
            <span className="text-sm font-semibold text-[#A3A6A3] [font-variant-numeric:tabular-nums] shrink-0">
              {item.value}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-[#27292A] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max((item.value / max) * 100, 3)}%`,
                background: color,
              }}
            />
          </div>
        </div>
      ))}

      {rest.length > 0 && (
        <div className="flex items-center justify-between pt-1 text-xs text-[#A3A6A3]">
          <span>
            {rest.length} more role{rest.length === 1 ? '' : 's'}
          </span>
          <span className="[font-variant-numeric:tabular-nums]">
            {rest.reduce((sum, i) => sum + i.value, 0)}
          </span>
        </div>
      )}
    </div>
  )
}
