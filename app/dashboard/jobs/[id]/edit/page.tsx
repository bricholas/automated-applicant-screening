import { createClient } from '@/lib/supabase/server'
import { notFound } from 'next/navigation'
import { JobForm, type JobFormValues } from '@/components/jobs/job-form'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

async function getJob(id: string): Promise<(JobFormValues & { deleted_at: string | null }) | null> {
  const supabase = await createClient()

  const { data: job, error } = await supabase
    .from('jobs')
    .select('id, title, department, location, employment_type, description, status, deleted_at')
    .eq('id', id)
    .single()

  if (error || !job) {
    return null
  }

  return job as JobFormValues & { deleted_at: string | null }
}

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const job = await getJob(id)

  if (!job || job.deleted_at) {
    notFound()
  }

  return (
    <div className="max-w-3xl">
      <Link
        href={`/dashboard/jobs/${job.id}`}
        className="inline-flex items-center gap-2 text-sm text-[#A3A6A3] hover:text-[#F1F2EF] mb-4"
      >
        <ArrowLeft size={16} />
        Back to Job
      </Link>

      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Edit Job</h1>
        <p className="text-[#A3A6A3]">Update the posting. Changes apply to future applications.</p>
      </div>

      <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
        <JobForm job={job} />
      </div>
    </div>
  )
}
