const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:8080').replace(/\/$/, '')

export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('crm_token')
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  if (res.status === 204) return null

  const text = await res.text()
  const data = text ? (() => { try { return JSON.parse(text) } catch { return {} } })() : null

  if (!res.ok) {
    const err = new Error(data?.message || data?.error || `Request failed (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}
