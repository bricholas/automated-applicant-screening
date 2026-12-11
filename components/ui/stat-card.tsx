import { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StatCardProps {
  title: string
  value: string | number
  icon: LucideIcon
  trend?: {
    value: string
    positive: boolean
  }
  className?: string
}

export function StatCard({ title, value, icon: Icon, trend, className }: StatCardProps) {
  return (
    <div className={cn('bg-[#202223] rounded-lg border border-[#353839] p-6', className)}>
      <div className="flex items-center justify-between mb-4">
        <span className="text-sm text-[#A3A6A3]">{title}</span>
        <Icon size={20} className="text-[#A3A6A3]" />
      </div>
      <div className="flex items-end justify-between">
        <span className="text-3xl font-bold text-[#F1F2EF]">{value}</span>
        {trend && (
          <span
            className={cn(
              'text-sm font-medium',
              trend.positive ? 'text-green-400' : 'text-red-400'
            )}
          >
            {trend.positive ? '+' : ''}{trend.value}
          </span>
        )}
      </div>
    </div>
  )
}
