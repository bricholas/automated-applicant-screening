import { cn } from '@/lib/utils'

interface BadgeProps {
  children: React.ReactNode
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info'
  className?: string
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium',
        {
          'bg-[#27292A] text-[#A3A6A3]': variant === 'default',
          'bg-[#D9FF63]/10 text-[#D9FF63]': variant === 'success',
          'bg-amber-500/10 text-amber-400': variant === 'warning',
          'bg-red-500/10 text-red-400': variant === 'danger',
          'bg-[#A795FF]/10 text-[#A795FF]': variant === 'info',
        },
        className
      )}
    >
      {children}
    </span>
  )
}

export function getDecisionBadgeVariant(decision: string): 'success' | 'warning' | 'danger' {
  const normalized = decision.toUpperCase()
  if (normalized === 'PASS') return 'success'
  if (normalized === 'REVIEW') return 'warning'
  return 'danger'
}

export function getStatusBadgeVariant(status: string): 'default' | 'success' | 'warning' | 'info' {
  const normalized = status.toLowerCase()
  if (normalized.includes('active') || normalized.includes('open')) return 'success'
  if (normalized.includes('pending') || normalized.includes('review')) return 'warning'
  if (normalized.includes('closed') || normalized.includes('filled')) return 'default'
  return 'info'
}
