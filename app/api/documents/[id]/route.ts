import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const supabase = await createClient()

  // RLS-scoped: this returns the row only if the signed-in recruiter owns it.
  // The nested join lets archived postings refuse downloads server-side, not
  // just by hiding the button in the UI.
  const { data: doc, error } = await supabase
    .from('application_documents')
    .select(
      'file_name, mime_type, storage_bucket, storage_path, applications!inner(jobs!inner(deleted_at))'
    )
    .eq('id', id)
    .single()
    .overrideTypes<
      {
        file_name: string | null
        mime_type: string | null
        storage_bucket: string
        storage_path: string | null
        applications: { jobs: { deleted_at: string | null } }
      },
      { merge: false }
    >()

  if (error || !doc || !doc.storage_path) {
    return new NextResponse('Document not found', { status: 404 })
  }

  // Archived job postings keep their extracted text and screening results, but
  // the original file stops being downloadable.
  if (doc.applications?.jobs?.deleted_at) {
    return new NextResponse(
      'This job posting has been archived, so the original file is no longer available.',
      { status: 410 }
    )
  }

  const { data: file, error: downloadError } = await supabase
    .storage
    .from(doc.storage_bucket)
    .download(doc.storage_path)

  if (downloadError || !file) {
    return new NextResponse('File unavailable', { status: 404 })
  }

  const fileName = (doc.file_name || 'document').replace(/[^\w.\- ]+/g, '_')

  return new NextResponse(file, {
    headers: {
      'Content-Type': doc.mime_type || file.type || 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
