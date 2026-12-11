import { createClient } from '@/lib/supabase/server'
import { notFound, unstable_rethrow } from 'next/navigation'
import { Badge, getDecisionBadgeVariant, getStatusBadgeVariant } from '@/components/ui/badge'
import { formatDateTime } from '@/lib/utils'
import Link from 'next/link'
import { ArrowLeft, FileText, Mail, Phone, Briefcase, Calendar, CheckCircle, XCircle, AlertCircle, Globe, Download } from 'lucide-react'

interface ApplicationDetail {
  id: string
  created_at: string
  status: string
  applicant: {
    full_name: string | null
    email: string | null
    phone: string | null
    portfolio_url: string | null
  }
  job: {
    id: string
    title: string
    department: string | null
    deleted_at: string | null
  }
}

interface Document {
  id: string
  document_type: string
  file_name: string
  storage_bucket: string
  storage_path: string | null
  extracted_text: string | null
}

interface ScreeningRun {
  id: string
  created_at: string
  score: number
  decision: string
  matched_requirements: unknown
  missing_requirements: unknown
  reason: string
}

async function getApplicationDetail(id: string): Promise<ApplicationDetail | null> {
  const supabase = await createClient()

  type QueryResult = {
    id: string
    created_at: string
    status: string
    applicants: { full_name: string | null; email: string | null; phone: string | null; portfolio_url: string | null }
    jobs: { id: string; title: string; department: string | null; deleted_at: string | null }
  }

  const { data, error } = await supabase
    .from('applications')
    .select(`
      id,
      created_at,
      status,
      applicants!inner(full_name, email, phone, portfolio_url),
      jobs!inner(id, title, department, deleted_at)
    `)
    .eq('id', id)
    .single()
    .overrideTypes<QueryResult, { merge: false }>()

  if (error || !data) {
    return null
  }

  return {
    id: data.id,
    created_at: data.created_at,
    status: data.status,
    applicant: data.applicants,
    job: data.jobs,
  }
}

async function getDocuments(applicationId: string): Promise<{ data: Document[] | null; error: string | null }> {
  try {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('application_documents')
      .select('id, document_type, file_name, storage_bucket, storage_path, extracted_text')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: true })

    if (error) throw error

    return { data: data || [], error: null }
  } catch (error) {
    unstable_rethrow(error)
    console.error('Documents fetch error:', error)
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to load documents',
    }
  }
}

async function getScreeningRuns(applicationId: string): Promise<{ data: ScreeningRun[] | null; error: string | null }> {
  try {
    const supabase = await createClient()

    const { data, error } = await supabase
      .from('screening_runs')
      .select('id, created_at, score, decision, matched_requirements, missing_requirements, reason')
      .eq('application_id', applicationId)
      .order('created_at', { ascending: false })

    if (error) throw error

    return { data: data || [], error: null }
  } catch (error) {
    unstable_rethrow(error)
    console.error('Screening runs fetch error:', error)
    return {
      data: null,
      error: error instanceof Error ? error.message : 'Failed to load screening results',
    }
  }
}

function RequirementItems({ value, bulletClass }: { value: unknown; bulletClass: string }) {
  const items: string[] = []

  if (Array.isArray(value)) {
    for (const v of value) {
      if (typeof v === 'string' && v.trim()) items.push(v.trim())
      else if (v != null) items.push(typeof v === 'object' ? JSON.stringify(v) : String(v))
    }
  } else if (typeof value === 'string' && value.trim()) {
    items.push(value.trim())
  } else if (value != null) {
    items.push(JSON.stringify(value))
  }

  if (items.length === 0) {
    return <li className="text-sm text-[#A3A6A3]">No data available</li>
  }

  return (
    <>
      {items.map((req, i) => (
        <li key={i} className="text-sm text-[#A3A6A3] flex items-start gap-2">
          <span className={`${bulletClass} mt-1`} aria-hidden="true"> {'\u2022'} </span>
          <span className="whitespace-pre-wrap">{req}</span>
        </li>
      ))}
    </>
  )
}

export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const appData = await getApplicationDetail(id)

  if (!appData) {
    notFound()
  }

  const application = appData

  const [docsResult, screeningsResult] = await Promise.all([
    getDocuments(id),
    getScreeningRuns(id),
  ])

  const latestScreening = screeningsResult.data?.[0] || null
  const documents = docsResult.data || []
  const resume = documents.find((d) => d.document_type.toLowerCase().includes('resume'))
  const coverLetter = documents.find((d) => d.document_type.toLowerCase().includes('cover'))

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/applicants"
          className="inline-flex items-center gap-2 text-sm text-[#A3A6A3] hover:text-[#F1F2EF] mb-4"
        >
          <ArrowLeft size={16} />
          Back to Applicants
        </Link>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#F1F2EF] mb-2">{application.applicant.full_name || "Unknown Applicant"}</h1>
            <div className="flex items-center gap-4 text-sm text-[#A3A6A3]">
              <div className="flex items-center gap-2">
                <Mail size={16} />
                {application.applicant.email || "No email"}
              </div>
              {application.applicant.phone && (
                <div className="flex items-center gap-2">
                  <Phone size={16} />
                  {application.applicant.phone}
                </div>
              )}
              {application.applicant.portfolio_url &&
                /^https?:\/\//i.test(application.applicant.portfolio_url) && (
                <a
                  href={application.applicant.portfolio_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 hover:text-[#A795FF]"
                >
                  <Globe size={16} />
                  Portfolio
                </a>
              )}
            </div>
          </div>
          <Badge variant={getStatusBadgeVariant(application.status)}>
            {application.status}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Latest Screening Result */}
          {latestScreening ? (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold text-[#F1F2EF]">Screening Result</h2>
                <div className="flex items-center gap-4">
                  {latestScreening.score !== null && (
                    <div className="text-2xl font-bold text-[#F1F2EF]">
                      {latestScreening.score}%
                    </div>
                  )}
                  <Badge variant={getDecisionBadgeVariant(latestScreening.decision)} className="text-base px-3 py-1">
                    {latestScreening.decision}
                  </Badge>
                </div>
              </div>

              {latestScreening.reason && (
                <div className="mb-6">
                  <h3 className="text-sm font-medium text-[#F1F2EF] mb-2">Analysis</h3>
                  <p className="text-sm text-[#A3A6A3] whitespace-pre-wrap">{latestScreening.reason}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {!!latestScreening.matched_requirements && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <CheckCircle size={18} className="text-[#D9FF63]" />
                      <h3 className="text-sm font-medium text-[#F1F2EF]">Matched Requirements</h3>
                    </div>
                    <ul className="space-y-2">
                      <RequirementItems value={latestScreening.matched_requirements} bulletClass="text-[#D9FF63]" />
                    </ul>
                  </div>
                )}

                {!!latestScreening.missing_requirements && (
                  <div>
                    <div className="flex items-center gap-2 mb-3">
                      <XCircle size={18} className="text-red-400" />
                      <h3 className="text-sm font-medium text-[#F1F2EF]">Missing Requirements</h3>
                    </div>
                    <ul className="space-y-2">
                      <RequirementItems value={latestScreening.missing_requirements} bulletClass="text-red-400" />
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <div className="flex items-center gap-3 text-[#A3A6A3]">
                <AlertCircle size={20} />
                <span>No screening results available yet</span>
              </div>
            </div>
          )}

          {/* Resume */}
          {resume && (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <div className="flex items-center gap-2 mb-4">
                <FileText size={20} className="text-[#D9FF63]" />
                <h2 className="text-lg font-semibold text-[#F1F2EF]">Resume</h2>
              </div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <p className="text-sm text-[#A3A6A3] truncate">File: {resume.file_name}</p>
                {resume.storage_path && !application.job.deleted_at && (
                  <a
                    href={`/api/documents/${resume.id}`}
                    className="inline-flex shrink-0 items-center gap-2 rounded-md border border-[#353839] px-3 py-1.5 text-sm text-[#D9FF63] hover:bg-[#27292A] transition-colors"
                  >
                    <Download size={16} />
                    Download
                  </a>
                )}
              </div>
              {resume.extracted_text ? (
                <div className="bg-[#17191A] rounded-lg p-4 max-h-96 overflow-y-auto">
                  <pre className="text-sm text-[#A3A6A3] whitespace-pre-wrap font-sans">{resume.extracted_text}</pre>
                </div>
              ) : (
                <p className="text-sm text-[#A3A6A3]">Resume content not available</p>
              )}
            </div>
          )}

          {/* Cover Letter */}
          {coverLetter && (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <div className="flex items-center gap-2 mb-4">
                <FileText size={20} className="text-[#A795FF]" />
                <h2 className="text-lg font-semibold text-[#F1F2EF]">Cover Letter</h2>
              </div>
              <div className="flex items-center justify-between gap-4 mb-4">
                <p className="text-sm text-[#A3A6A3] truncate">File: {coverLetter.file_name}</p>
                {coverLetter.storage_path && !application.job.deleted_at && (
                  <a
                    href={`/api/documents/${coverLetter.id}`}
                    className="inline-flex shrink-0 items-center gap-2 rounded-md border border-[#353839] px-3 py-1.5 text-sm text-[#A795FF] hover:bg-[#27292A] transition-colors"
                  >
                    <Download size={16} />
                    Download
                  </a>
                )}
              </div>
              {coverLetter.extracted_text ? (
                <div className="bg-[#17191A] rounded-lg p-4 max-h-96 overflow-y-auto">
                  <pre className="text-sm text-[#A3A6A3] whitespace-pre-wrap font-sans">{coverLetter.extracted_text}</pre>
                </div>
              ) : (
                <p className="text-sm text-[#A3A6A3]">Cover letter content not available</p>
              )}
            </div>
          )}

          {!resume && !coverLetter && (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <div className="flex items-center gap-3 text-[#A3A6A3]">
                <FileText size={20} />
                <span>No documents available</span>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* Application Details */}
          <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
            <h2 className="text-lg font-semibold text-[#F1F2EF] mb-4">Application Details</h2>
            <dl className="space-y-4">
              <div>
                <dt className="text-xs text-[#A3A6A3] mb-1 uppercase tracking-wider">Job Position</dt>
                <dd className="text-sm text-[#F1F2EF]">
                  <Link
                    href={`/dashboard/jobs/${application.job.id}`}
                    className="hover:text-[#D9FF63] flex items-center gap-2"
                  >
                    <Briefcase size={16} />
                    {application.job.title}
                  </Link>
                  {application.job.deleted_at && (
                    <span className="mt-1 block text-xs text-amber-400">
                      This posting has been deleted â€” the application is kept as an archived record.
                    </span>
                  )}
                </dd>
              </div>
              {application.job.department && (
                <div>
                  <dt className="text-xs text-[#A3A6A3] mb-1 uppercase tracking-wider">Department</dt>
                  <dd className="text-sm text-[#F1F2EF]">{application.job.department}</dd>
                </div>
              )}
              <div>
                <dt className="text-xs text-[#A3A6A3] mb-1 uppercase tracking-wider">Applied</dt>
                <dd className="text-sm text-[#F1F2EF] flex items-center gap-2">
                  <Calendar size={16} />
                  {formatDateTime(application.created_at)}
                </dd>
              </div>
            </dl>
          </div>

          {/* Screening History */}
          {screeningsResult.data && screeningsResult.data.length > 1 && (
            <div className="bg-[#202223] rounded-lg border border-[#353839] p-6">
              <h2 className="text-lg font-semibold text-[#F1F2EF] mb-4">Screening History</h2>
              <div className="space-y-3">
                {screeningsResult.data.map((screening) => (
                  <div key={screening.id} className="pb-3 border-b border-[#353839] last:border-0 last:pb-0">
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant={getDecisionBadgeVariant(screening.decision)}>
                        {screening.decision}
                      </Badge>
                      {screening.score !== null && (
                        <span className="text-sm font-semibold text-[#F1F2EF]">{screening.score}%</span>
                      )}
                    </div>
                    <p className="text-xs text-[#A3A6A3]">{formatDateTime(screening.created_at)}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
