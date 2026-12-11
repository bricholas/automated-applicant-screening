import { JobForm } from '@/components/jobs/job-form'

export default async function NewJobPage() {
  return (
    <div className="max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-[#F1F2EF] mb-1">Create New Job</h1>
        <p className="text-[#A3A6A3]">Add a new job posting to start receiving applications</p>
      </div>

      <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
        <JobForm />
      </div>
    </div>
  )
}
