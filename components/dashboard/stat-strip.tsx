import { LucideIcon } from 'lucide-react'

/**
 * Secondary stat strip — the context row under the KPI cards.
 *
 * These numbers matter but don't deserve a full card. Grouping them in one
 * slim panel keeps the KPI row focused on the four metrics that lead.
 */

interface StripItem {
  icon: LucideIcon
  label: string
  value: string | number
}

interface StatStripProps {
  items: StripItem[]
}

export function StatStrip({ items }: StatStripProps) {
  return (
    <div className="bg-[#202223] rounded-lg border border-[#353839] px-5 py-4">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-x-6 gap-y-4">
        {items.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3 min-w-0">
            <span className="grid place-items-center w-8 h-8 shrink-0 rounded-lg bg-[#27292A] text-[#A3A6A3]">
              <Icon size={16} />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-[#A3A6A3]">
                {label}
              </div>
              <div className="text-[15px] font-bold text-[#F1F2EF] [font-variant-numeric:tabular-nums] truncate">
                {value}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
