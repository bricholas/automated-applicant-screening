'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Trash2 } from 'lucide-react'

/**
 * Deletes a job posting.
 *
 * - Job has no applications -> real delete (nothing to preserve).
 * - Job has applications   -> soft delete: `deleted_at` is stamped and status is
 *   set to `closed`. Applications, documents and screening runs are kept, because
 *   `applications.job_id` is NOT NULL with no cascade.
 */
export function DeleteJobButton({
  jobId,
  applicationCount,
}: {
  jobId: string
  applicationCount: number
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const willArchive = applicationCount > 0
  const noun = applicationCount === 1 ? 'application' : 'applications'

  const handleDelete = async () => {
    setError('')
    setLoading(true)

    try {
      const supabase = createClient()

      if (willArchive) {
        const now = new Date().toISOString()
        const { data, error: updateError } = await supabase
          .from('jobs')
          .update({ deleted_at: now, status: 'closed', updated_at: now })
          .eq('id', jobId)
          .select('id')

        if (updateError) throw updateError

        // RLS filters silently: a non-owner update returns no error and no rows.
        if (!data || data.length === 0) {
          throw new Error(
            'No job was archived. It may already be deleted, or you may not have permission to change it.'
          )
        }
      } else {
        const { data, error: deleteError } = await supabase
          .from('jobs')
          .delete()
          .eq('id', jobId)
          .select('id')

        if (deleteError) {
          // 23503 = foreign key violation: an application arrived after page load.
          if (deleteError.code === '23503') {
            throw new Error(
              'This job now has applications, so it can no longer be deleted. Reload the page to archive it instead.'
            )
          }
          throw deleteError
        }

        if (!data || data.length === 0) {
          throw new Error(
            'No job was deleted. It may already be gone, or you may not have permission to delete it.'
          )
        }
      }

      router.push('/dashboard/jobs')
      router.refresh()
    } catch (err) {
      console.error('Job delete error:', err)
      setError(err instanceof Error ? err.message : 'Failed to delete job')
      setLoading(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError('')
          setConfirming(true)
        }}
        className="flex items-center gap-2 px-3 py-1.5 text-sm font-medium bg-[#27292A] text-[#F1F2EF] rounded-lg hover:bg-red-500/20 hover:text-red-400 transition-colors"
      >
        <Trash2 size={16} />
        Delete
      </button>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#353839] bg-[#202223] p-6">
            <div className="flex items-start gap-3">
              <AlertTriangle size={20} className="text-red-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-lg font-semibold text-[#F1F2EF]">
                  {willArchive ? 'Delete this job posting?' : 'Delete this posting permanently?'}
                </h2>
                <p className="mt-2 text-sm text-[#A3A6A3]">
                  {willArchive
                    ? `The ${applicationCount} ${noun} already applied will be archived, not removed. ` +
                      'Their screening results and extracted document text are kept, and the job ' +
                      'title stays on each application. Downloadable originals are hidden. The ' +
                      'posting stops appearing in Jobs and receives no new applications.'
                    : 'This posting has no applications, so it will be removed permanently. ' +
                      'This cannot be undone.'}
                </p>
              </div>
            </div>

            {error && (
              <p className="mt-4 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">
                {error}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={loading}
                className="px-4 py-2 text-sm font-medium bg-[#27292A] text-[#F1F2EF] rounded-lg hover:bg-[#353839] transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={loading}
                className="px-4 py-2 text-sm font-semibold bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? 'Deleting...' : willArchive ? 'Delete and archive' : 'Delete permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
