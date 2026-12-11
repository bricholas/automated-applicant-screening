import { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * KPI card — the lead metric of the overview.
 *
 * Deliberately heavier than the old `StatCard`: a larger value, a tinted icon
 * chip, and a `foot` line that gives the number context. A bare count tells a
 * recruiter very little; "12% of all applications" tells them something.
 */

export type KpiTone = 'lime' | 'violet' | 'amber' | 'red' | 'neutral'

const TONES: Record<
  KpiTone,
  { icon: string; ring: string; value: string }
> = {
  lime: {
    icon: 'bg-[#D9FF63]/10 text-[#D9FF63]',
    ring: 'hover:border-[#D9FF63]/40',
    value: 'text-[#F1F2EF]',
  },
  violet: {
    icon: 'bg-[#A795FF]/10 text-[#A795FF]',
    ring: 'hover:border-[#A795FF]/40',
    value: 'text-[#F1F2EF]',
  },
  amber: {
    icon: 'bg-amber-400/10 text-amber-400',
    ring: 'hover:border-amber-400/40',
    value: 'text-[#F1F2EF]',
  },
  red: {
    icon: 'bg-red-400/10 text-red-400',
    ring: 'hover:border-red-400/40',
    value: 'text-[#F1F2EF]',
  },
  neutral: {
    icon: 'bg-[#27292A] text-[#A3A6A3]',
    ring: 'hover:border-[#4a4e4f]',
    value: 'text-[#F1F2EF]',
  },
}

interface KpiCardProps {
  label: string
  value: number | string
  icon: LucideIcon
  tone?: KpiTone
  /** Context line under the value, e.g. "42% of all applications". */
  foot?: string
  /** Optional badge in the top-right, e.g. "+12%". */
  badge?: { text: string; tone: 'up' | 'down' | 'flat' }
  className?: string
}

export function KpiCard({
  label,
  value,
  icon: Icon,
  tone = 'neutral',
  foot,
  badge,
  className,
}: KpiCardProps) {
  const styles = TONES[tone]

  return (
    <div
      className={cn(
        'bg-[#202223] rounded-lg border border-[#353839] p-5 transition-colors',
        styles.ring,
        className
      )}
    >
      <div className="flex items-start justify-between mb-3">
        <span
          className={cn(
            'grid place-items-center w-9 h-9 rounded-lg',
            styles.icon
          )}
        >
          <Icon size={18} />
        </span>

        {badge && (
          <span
            className={cn(
              'text-xs font-semibold px-2 py-0.5 rounded-full',
              badge.tone === 'up' && 'bg-[#D9FF63]/10 text-[#D9FF63]',
              badge.tone === 'down' && 'bg-red-400/10 text-red-400',
              badge.tone === 'flat' && 'bg-[#27292A] text-[#A3A6A3]'
            )}
          >
            {badge.text}
          </span>
        )}
      </div>

      <div className="text-sm text-[#A3A6A3] mb-1.5">{label}</div>

      {/* tabular-nums keeps digits the same width across cards, so the numbers
          line up when you scan down the row. */}
      <div
        className={cn(
          'text-[28px] leading-none font-bold tracking-[-0.02em] [font-variant-numeric:tabular-nums]',
          styles.value
        )}
      >
        {value}
      </div>

      {foot && <div className="text-xs text-[#A3A6A3] mt-2">{foot}</div>}
    </div>
  )
}
