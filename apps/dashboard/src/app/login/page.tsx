'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQueryClient } from '@tanstack/react-query'
import { apiClient, setTokens } from '@/shared/api/api.client'

interface FormState {
  email: string
  password: string
  error: string | null
  loading: boolean
}

interface LoginResponse {
  access_token: string
  refresh_token: string
}

export default function LoginPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [form, setForm] = useState<FormState>({
    email: '', password: '', error: null, loading: false,
  })
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const errors: { email?: string; password?: string } = {}
    if (!form.email) errors.email = 'Email is required'
    if (!form.password) errors.password = 'Password is required'
    if (Object.keys(errors).length > 0) { setFieldErrors(errors); return }
    setFieldErrors({})
    setForm(f => ({ ...f, loading: true, error: null }))
    try {
      const data = await apiClient<LoginResponse>('/auth/login', {
        method: 'POST',
        body: { email: form.email, password: form.password },
      })
      setTokens(data.access_token, data.refresh_token)
      queryClient.invalidateQueries({ queryKey: ['me'] })
      router.push('/campaigns')
    } catch (err: any) {
      setForm(f => ({ ...f, loading: false, error: err.message ?? 'Login failed' }))
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface">
      {/* Ambient glow behind card */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/3 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-500/5 blur-[100px]" />
      </div>

      <div className="relative z-10 w-full max-w-sm space-y-8 px-4">
        {/* Wordmark */}
        <div className="text-center">
          <h1 className="text-sm font-black tracking-[0.25em] text-content">
            DISSIPATE
          </h1>
          <p className="mt-2 text-xs font-medium tracking-wide text-content-muted">
            CIB Detection Platform
          </p>
        </div>

        {/* Login card */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-border bg-surface-card p-8 shadow-2xl backdrop-blur-sm"
        >
          {/* Error banner */}
          {form.error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3">
              <svg className="mt-0.5 h-4 w-4 shrink-0 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
              <p className="text-xs text-red-300">{form.error}</p>
            </div>
          )}

          {/* Email field */}
          <div className="space-y-1.5">
            <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-content-secondary">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              className="w-full rounded-lg border border-border bg-gray-800/70 px-3.5 py-2.5 text-xs text-content placeholder-content-muted transition-colors focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
              placeholder="analyst@agency.gov"
            />
            {fieldErrors.email && <p className="text-xs text-red-400">{fieldErrors.email}</p>}
          </div>

          {/* Password field */}
          <div className="space-y-1.5">
            <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-content-secondary">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
              className="w-full rounded-lg border border-border bg-gray-800/70 px-3.5 py-2.5 text-xs text-content placeholder-content-muted transition-colors focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/30"
              placeholder="Enter password"
            />
            {fieldErrors.password && <p className="text-xs text-red-400">{fieldErrors.password}</p>}
          </div>

          {/* Submit button */}
          <button
            type="submit"
            disabled={form.loading}
            className="w-full rounded-lg bg-cyan-600 py-2.5 text-xs font-bold tracking-wide text-white transition-all hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {form.loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
                Authenticating...
              </span>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        {/* Footer */}
        <p className="text-center text-xs text-content-muted">
          Authorized personnel only. All sessions are monitored.
        </p>
      </div>
    </main>
  )
}
