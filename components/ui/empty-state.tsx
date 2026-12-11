import { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: {
    label: string
    href: string
  }
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="rounded-full bg-[#202223] p-6 mb-4">
        <Icon size={48} className="text-[#A3A6A3]" />
      </div>
      <h3 className="text-lg font-semibold text-[#F1F2EF] mb-2">{title}</h3>
      <p className="text-sm text-[#A3A6A3] max-w-md mb-6">{description}</p>
      {action && (
        <a
          href={action.href}
          className="px-4 py-2 bg-[#D9FF63] text-[#17191A] font-medium rounded-lg hover:bg-[#c9ef53] transition-colors"
        >
          {action.label}
        </a>
      )}
    </div>
  )
}
