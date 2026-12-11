export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

// Generated to match the live Supabase schema (project <project-ref>).
// Source of truth: docs/database-schema.md
export interface Database {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      jobs: {
        Row: {
          id: string
          created_at: string
          updated_at: string
          owner_id: string
          title: string
          department: string | null
          location: string | null
          employment_type: string | null
          description: string
          status: string
          deleted_at: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          updated_at?: string
          owner_id: string
          title: string
          department?: string | null
          location?: string | null
          employment_type?: string | null
          description: string
          status?: string
          deleted_at?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          updated_at?: string
          owner_id?: string
          title?: string
          department?: string | null
          location?: string | null
          employment_type?: string | null
          description?: string
          status?: string
          deleted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "jobs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      applicants: {
        Row: {
          id: string
          created_at: string
          owner_id: string
          full_name: string | null
          email: string | null
          phone: string | null
          portfolio_url: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          owner_id: string
          full_name?: string | null
          email?: string | null
          phone?: string | null
          portfolio_url?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          owner_id?: string
          full_name?: string | null
          email?: string | null
          phone?: string | null
          portfolio_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "applicants_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      applications: {
        Row: {
          id: string
          created_at: string
          owner_id: string
          job_id: string
          applicant_id: string
          status: string
        }
        Insert: {
          id?: string
          created_at?: string
          owner_id: string
          job_id: string
          applicant_id: string
          status?: string
        }
        Update: {
          id?: string
          created_at?: string
          owner_id?: string
          job_id?: string
          applicant_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_applicant_id_fkey"
            columns: ["applicant_id"]
            isOneToOne: false
            referencedRelation: "applicants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      application_documents: {
        Row: {
          id: string
          created_at: string
          owner_id: string
          application_id: string
          file_name: string
          mime_type: string | null
          document_type: string
          storage_bucket: string
          storage_path: string | null
          extracted_text: string | null
        }
        Insert: {
          id?: string
          created_at?: string
          owner_id: string
          application_id: string
          file_name: string
          mime_type?: string | null
          document_type?: string
          storage_bucket?: string
          storage_path?: string | null
          extracted_text?: string | null
        }
        Update: {
          id?: string
          created_at?: string
          owner_id?: string
          application_id?: string
          file_name?: string
          mime_type?: string | null
          document_type?: string
          storage_bucket?: string
          storage_path?: string | null
          extracted_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "application_documents_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_documents_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      screening_runs: {
        Row: {
          id: string
          created_at: string
          owner_id: string
          application_id: string
          score: number
          decision: string
          matched_requirements: Json
          missing_requirements: Json
          reason: string
        }
        Insert: {
          id?: string
          created_at?: string
          owner_id: string
          application_id: string
          score: number
          decision: string
          matched_requirements?: Json
          missing_requirements?: Json
          reason: string
        }
        Update: {
          id?: string
          created_at?: string
          owner_id?: string
          application_id?: string
          score?: number
          decision?: string
          matched_requirements?: Json
          missing_requirements?: Json
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "screening_runs_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "screening_runs_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: Record<never, never>
    Functions: {
      /**
       * Aggregated overview metrics for the recruiter dashboard.
       * SECURITY INVOKER, so RLS still scopes the result to the caller.
       * The return shape is validated in `lib/dashboard/overview.ts`.
       */
      dashboard_stats: {
        Args: Record<never, never>
        Returns: Json
      }
      /**
       * The single inbound write path (n8n → Supabase). Not called by the
       * dashboard; typed here so the contract stays visible.
       */
      store_application: {
        Args: {
          p_owner_id: string
          p_job_id: string
          p_applicant: Json
          p_screening: Json
          p_documents: Json
          p_status?: string
        }
        Returns: Json
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}