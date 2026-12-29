const AGENT_BASE = (import.meta.env.VITE_AGENT_URL || 'http://localhost:8001').replace(/\/$/, '')

async function agentFetch(path, options = {}) {
  const token = localStorage.getItem('crm_token')
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const res = await fetch(`${AGENT_BASE}${path}`, { ...options, headers })
  const text = await res.text()
  const data = text ? (() => { try { return JSON.parse(text) } catch { return null } })() : null

  if (!res.ok) {
    const err = new Error(data?.detail || data?.message || `Agent request failed (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}

export function getAgentBaseUrl() {
  return AGENT_BASE
}

export function checkAgentHealth() {
  return agentFetch('/health', { method: 'GET' })
}

export function sendAgentChat({ shopId, threadId, message }) {
  return agentFetch('/agent/chat', {
    method: 'POST',
    body: JSON.stringify({ shopId: Number(shopId), threadId, message }),
  })
}

export function resumeAgentAction({ shopId, threadId, approved }) {
  return agentFetch('/agent/resume', {
    method: 'POST',
    body: JSON.stringify({ shopId: Number(shopId), threadId, approved }),
  })
}

export function deleteAgentSession({ shopId, threadId }) {
  return agentFetch(`/agent/session/${encodeURIComponent(threadId)}?shopId=${encodeURIComponent(shopId)}`, {
    method: 'DELETE',
  })
}
