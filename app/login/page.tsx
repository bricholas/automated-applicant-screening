import { LoginForm } from '@/components/auth/login-form'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export default async function LoginPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (user) {
    redirect('/dashboard')
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#17191A] px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-[#F1F2EF] mb-2">ATS Dashboard</h1>
          <p className="text-[#A3A6A3]">Sign in to access the recruiter dashboard</p>
        </div>
        <LoginForm />
      </div>
    </div>
  )
}
