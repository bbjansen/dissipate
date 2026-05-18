const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000'
const API_PREFIX = '/v1'

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  headers?: Record<string, string>
}

export async function apiClient<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, headers = {} } = options
  const fetchOptions: RequestInit = {
    method,
    credentials: 'include',
    headers: { ...headers },
  }
  if (body !== undefined) {
    fetchOptions.headers = { ...fetchOptions.headers as Record<string, string>, 'Content-Type': 'application/json' }
    fetchOptions.body = JSON.stringify(body)
  }
  const versionedPath = path.startsWith('/v1/') ? path : `${API_PREFIX}${path}`
  const res = await fetch(`${BASE_URL}${versionedPath}`, fetchOptions)
  if (!res.ok) {
    const data = await res.json().catch(() => ({ message: res.statusText }))
    throw new ApiError(res.status, data.message ?? res.statusText)
  }
  return res.json() as Promise<T>
}
