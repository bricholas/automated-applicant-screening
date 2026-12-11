import { AlertCircle } from 'lucide-react'

interface ErrorStateProps {
  title?: string
  message: string
}

export function ErrorState({ title = 'Error', message }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="rounded-full bg-red-500/10 p-6 mb-4">
        <AlertCircle size={48} className="text-red-400" />
      </div>
      <h3 className="text-lg font-semibold text-[#F1F2EF] mb-2">{title}</h3>
      <p className="text-sm text-[#A3A6A3] max-w-md">{message}</p>
    </div>
  )
}
