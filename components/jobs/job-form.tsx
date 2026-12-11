'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'

export interface JobFormValues {
  id: string
  title: string
  department: string | null
  location: string | null
  employment_type: string | null
  description: string | null
  status: string
}

export function JobForm({ job }: { job?: JobFormValues }) {
  const router = useRouter()
  const isEdit = Boolean(job)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [formData, setFormData] = useState({
    title: job?.title ?? '',
    department: job?.department ?? '',
    location: job?.location ?? '',
    employment_type: job?.employment_type ?? '',
    description: job?.description ?? '',
    status: job?.status ?? 'active',
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const supabase = createClient()

      const payload = {
        title: formData.title.trim(),
        department: formData.department.trim() || null,
        location: formData.location.trim() || null,
        employment_type: formData.employment_type || null,
        description: formData.description.trim(),
        status: formData.status,
      }

      if (isEdit && job) {
        const { data, error: updateError } = await supabase
          .from('jobs')
          .update({ ...payload, updated_at: new Date().toISOString() })
          .eq('id', job.id)
          .select('id')

        if (updateError) {
          throw updateError
        }

        // RLS filters silently: a non-owner update returns no error and no rows.
        if (!data || data.length === 0) {
          throw new Error(
            'No job was updated. It may have been deleted, or you may not have permission to change it.'
          )
        }

        router.push(`/dashboard/jobs/${job.id}`)
        router.refresh()
        return
      }

      // Get current user for owner_id
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        throw new Error('You must be logged in to create a job')
      }

      const { data: insertData, error: insertError } = await supabase
        .from('jobs')
        .insert({ owner_id: user.id, ...payload })
        .select('id')
        .single()

      if (insertError) {
        throw insertError
      }

      if (!insertData) {
        throw new Error('No data returned from insert')
      }

      // Redirect to jobs list (detail page might have cache issues)
      router.push('/dashboard/jobs')
      router.refresh()
    } catch (err) {
      console.error(isEdit ? 'Job update error:' : 'Job creation error:', err)
      setError(
        err instanceof Error
          ? err.message
          : isEdit
            ? 'Failed to update job'
            : 'Failed to create job'
      )
      setLoading(false)
    }
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }))
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="title" className="block text-sm font-medium text-[#F1F2EF] mb-2">
          Job Title *
        </label>
        <input
          id="title"
          name="title"
          type="text"
          value={formData.title}
          onChange={handleChange}
          required
          className="w-full px-4 py-2 bg-[#17191A] border border-[#353839] rounded-lg text-[#F1F2EF] placeholder-[#A3A6A3] focus:outline-none focus:ring-2 focus:ring-[#D9FF63] focus:border-transparent"
          placeholder="e.g. Senior Software Engineer"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="department" className="block text-sm font-medium text-[#F1F2EF] mb-2">
            Department
          </label>
          <input
            id="department"
            name="department"
            type="text"
            value={formData.department}
            onChange={handleChange}
            className="w-full px-4 py-2 bg-[#17191A] border border-[#353839] rounded-lg text-[#F1F2EF] placeholder-[#A3A6A3] focus:outline-none focus:ring-2 focus:ring-[#D9FF63] focus:border-transparent"
            placeholder="e.g. Engineering"
          />
        </div>

        <div>
          <label htmlFor="location" className="block text-sm font-medium text-[#F1F2EF] mb-2">
            Location
          </label>
          <input
            id="location"
            name="location"
            type="text"
            value={formData.location}
            onChange={handleChange}
            className="w-full px-4 py-2 bg-[#17191A] border border-[#353839] rounded-lg text-[#F1F2EF] placeholder-[#A3A6A3] focus:outline-none focus:ring-2 focus:ring-[#D9FF63] focus:border-transparent"
            placeholder="e.g. Remote, San Francisco"
          />
        </div>

        <div>
          <label htmlFor="employment_type" className="block text-sm font-medium text-[#F1F2EF] mb-2">
            Employment Type
          </label>
          <select
            id="employment_type"
            name="employment_type"
            value={formData.employment_type}
            onChange={handleChange}
            className="w-full px-4 py-2 bg-[#17191A] border border-[#353839] rounded-lg text-[#F1F2EF] focus:outline-none focus:ring-2 focus:ring-[#D9FF63] focus:border-transparent"
          >
            <option value="">Select type...</option>
            <option value="Full-time">Full-time</option>
            <option value="Part-time">Part-time</option>
            <option value="Contract">Contract</option>
            <option value="Internship">Internship</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="description" className="block text-sm font-medium text-[#F1F2EF] mb-2">
          Job Description *
        </label>
        <textarea
          id="description"
          name="description"
          value={formData.description}
          onChange={handleChange}
          rows={isEdit ? 14 : 6}
          required
          className="w-full px-4 py-2 bg-[#17191A] border border-[#353839] rounded-lg text-[#F1F2EF] placeholder-[#A3A6A3] focus:outline-none focus:ring-2 focus:ring-[#D9FF63] focus:border-transparent resize-none"
          placeholder="Describe the role, responsibilities, and what the candidate will be doing..."
        />
        {isEdit && (
          <p className="mt-2 text-xs text-[#A3A6A3]">
            This text is what the AI screener evaluates applicants against. Keep the
            <span className="text-[#F1F2EF]"> REQUIRED QUALIFICATIONS</span> and
            <span className="text-[#F1F2EF]"> PREFERRED QUALIFICATIONS</span> headings —
            the screening prompt splits on them.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="status" className="block text-sm font-medium text-[#F1F2EF] mb-2">
          Status
        </label>
        <select
          id="status"
          name="status"
          value={formData.status}
          onChange={handleChange}
          className="w-full px-4 py-2 bg-[#17191A] border border-[#353839] rounded-lg text-[#F1F2EF] focus:outline-none focus:ring-2 focus:ring-[#D9FF63] focus:border-transparent"
        >
          <option value="active">Active</option>
          <option value="paused">Paused</option>
          <option value="draft">Draft</option>
          <option value="closed">Closed</option>
        </select>
        {isEdit && (
          <p className="mt-2 text-xs text-[#A3A6A3]">
            Only <span className="text-[#F1F2EF]">Active</span> jobs are visible to the
            email router. Paused, draft and closed jobs will not receive new applications.
          </p>
        )}
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-[#D9FF63] text-[#17191A] font-semibold rounded-lg hover:bg-[#c9ef53] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading
            ? isEdit
              ? 'Saving...'
              : 'Creating...'
            : isEdit
              ? 'Save Changes'
              : 'Create Job'}
        </button>
        <button
          type="button"
          onClick={() => (isEdit && job ? router.push(`/dashboard/jobs/${job.id}`) : router.back())}
          className="px-6 py-2.5 bg-[#27292A] text-[#F1F2EF] font-medium rounded-lg hover:bg-[#353839] transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
