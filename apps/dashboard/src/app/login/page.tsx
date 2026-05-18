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
    <main className="flex min-h-screen items-center justify-center bg-gray-950">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-xl bg-gray-900 p-8 shadow-xl">
        <h1 className="text-2xl font-bold text-white">Dissipate</h1>
        <p className="text-sm text-gray-400">Analyst Dashboard — Sign in</p>

        <div className="space-y-1">
          <label htmlFor="email" className="block text-sm font-medium text-gray-300">Email</label>
          <input
            id="email" type="email" autoComplete="email"
            value={form.email}
            onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
            className="w-full rounded-lg bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {fieldErrors.email && <p className="text-xs text-red-400">{fieldErrors.email}</p>}
        </div>

        <div className="space-y-1">
          <label htmlFor="password" className="block text-sm font-medium text-gray-300">Password</label>
          <input
            id="password" type="password" autoComplete="current-password"
            value={form.password}
            onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
            className="w-full rounded-lg bg-gray-800 px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {fieldErrors.password && <p className="text-xs text-red-400">{fieldErrors.password}</p>}
        </div>

        {form.error && <p className="text-sm text-red-400">{form.error}</p>}

        <button
          type="submit" disabled={form.loading}
          className="w-full rounded-lg bg-blue-600 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {form.loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  )
}
