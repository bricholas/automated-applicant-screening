'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Briefcase, Users, Settings } from 'lucide-react'
import { cn } from '@/lib/utils'

const navigation = [
  { name: 'Overview', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Jobs', href: '/dashboard/jobs', icon: Briefcase },
  { name: 'Applicants', href: '/dashboard/applicants', icon: Users },
  { name: 'Settings', href: '/dashboard/settings', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside className="w-64 bg-[#202223] border-r border-[#353839] flex flex-col">
      <div className="p-6">
        <h1 className="text-xl font-bold text-[#D9FF63]">Dashboard</h1>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {navigation.map((item) => {
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
          return (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                isActive
                  ? 'bg-[#D9FF63]/10 text-[#D9FF63]'
                  : 'text-[#A3A6A3] hover:bg-[#27292A] hover:text-[#F1F2EF]'
              )}
            >
              <item.icon size={20} />
              {item.name}
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-[#353839]">
        <p className="text-xs text-[#A3A6A3] text-center">
          Applicant Tracking System
        </p>
      </div>
    </aside>
  )
}
