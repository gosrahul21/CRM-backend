import { useEffect, useRef, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../app/AuthContext'
import { Alert } from '../../components/Alert'
import { IconMic, IconSend, IconSparkles } from '../../components/Icons'
import {
  checkAgentHealth,
  deleteAgentSession,
  getAgentBaseUrl,
  resumeAgentAction,
  sendAgentChat,
} from '../../lib/agentApi'
import { newThreadId, speakText, useHoldToTalk } from '../../lib/voice'

const QUICK_PROMPTS = [
  'Aaj ki sale kitni hui?',
  'Sabhi products dikhao',
  'Customers list dikhao',
  '2 Maggi ka cash bill banao',
]

function resolveRoute(shopId, screen) {
  const map = {
    DAILY_SALES_DASHBOARD: `/shops/${shopId}/home`,
    HOME: `/shops/${shopId}/home`,
    DRAFT_SALE: `/shops/${shopId}/sales`,
    SALES: `/shops/${shopId}/sales`,
    PRODUCTS: `/shops/${shopId}/stock`,
    BATCHES: `/shops/${shopId}/stock`,
    STOCK: `/shops/${shopId}/stock`,
    CUSTOMERS: `/shops/${shopId}/customers`,
    CUSTOMER_DETAIL: `/shops/${shopId}/customers`,
    MEMBERS: `/shops/${shopId}/more`,
    LOGIN: '/login',
  }
  return map[screen] || null
}

function getStorageKey(shopId) {
  return `crm_agent_chat_${shopId}`
}

function loadSavedChat(shopId) {
  try {
    const raw = localStorage.getItem(getStorageKey(shopId))
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed.threadId === 'string' && Array.isArray(parsed.messages)) {
      return parsed
    }
  } catch {
    // Ignore invalid localStorage payload
  }
  return null
}

export function AssistantPage() {
  const { shop, shopId } = useOutletContext()
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [threadId, setThreadId] = useState(() => loadSavedChat(shopId)?.threadId || newThreadId())
  const [messages, setMessages] = useState(() => loadSavedChat(shopId)?.messages || [])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [agentOnline, setAgentOnline] = useState(null)
  const [voiceEnabled, setVoiceEnabled] = useState(false)

  const bottomRef = useRef(null)
  const hasJwt = Boolean(localStorage.getItem('crm_token'))

  useEffect(() => {
    const saved = loadSavedChat(shopId)
    setThreadId(saved?.threadId || newThreadId())
    setMessages(saved?.messages || [])
    setError('')
  }, [shopId])

  useEffect(() => {
    try {
      localStorage.setItem(getStorageKey(shopId), JSON.stringify({ threadId, messages }))
    } catch {
      // Ignore storage quota errors
    }
  }, [shopId, threadId, messages])

  useEffect(() => {
    let active = true
    checkAgentHealth()
      .then(() => { if (active) setAgentOnline(true) })
      .catch(() => { if (active) setAgentOnline(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, busy])

  const appendAssistantResponse = (res) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random()}`,
        role: 'assistant',
        text: res.replyText || 'Done.',
        status: res.status || 'ok',
        uiAction: res.uiAction || { type: 'NONE' },
        data: res.data ?? null,
        pendingActions: res.pendingActions || [],
        resolved: false,
      },
    ])

    if (voiceEnabled && res.replyText) {
      speakText(res.replyText)
    }

    if (res.status === 'error' && res.uiAction?.screen === 'LOGIN') {
      logout()
      navigate('/login', { replace: true })
    }
  }

  const handleSend = async (overrideText) => {
    const text = (overrideText ?? input).trim()
    if (!text || busy) return

    setError('')
    if (!overrideText) setInput('')
    setMessages((prev) => [
      ...prev,
      { id: `${Date.now()}-u`, role: 'user', text },
    ])
    setBusy(true)

    try {
      const res = await sendAgentChat({ shopId, threadId, message: text })
      setAgentOnline(true)
      appendAssistantResponse(res)
    } catch (err) {
      if (err.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleDecision = async (msgId, approved) => {
    if (busy) return
    setError('')
    setBusy(true)
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, resolved: true, decision: approved ? 'Approved' : 'Cancelled' } : m))
    )

    try {
      const res = await resumeAgentAction({ shopId, threadId, approved })
      appendAssistantResponse(res)
    } catch (err) {
      if (err.status === 401) {
        logout()
        navigate('/login', { replace: true })
        return
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const { listening, bind: micBind } = useHoldToTalk({
    disabled: busy,
    onInterim: (text) => setInput(text),
    onFinal: (spoken) => {
      setInput('')
      handleSend(spoken)
    },
    onError: (msg) => setError(msg),
  })

  const handleClearChat = () => {
    deleteAgentSession({ shopId, threadId }).catch(() => {})
    try {
      localStorage.removeItem(getStorageKey(shopId))
    } catch {
      // Ignore storage errors
    }
    setMessages([])
    setThreadId(newThreadId())
    setError('')
  }

  return (
    <div className="chat-page">
      <div className="page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IconSparkles size={22} />
            AI Assistant
          </h1>
          <p className="page-subtitle">
            {shop.name} · JWT {hasJwt ? 'attached' : 'missing'} · {getAgentBaseUrl()}
          </p>
        </div>
        <div className="chat-header-actions">
          <span className={`badge ${agentOnline === true ? 'badge-green' : agentOnline === false ? 'badge-danger' : 'badge-muted'}`}>
            {agentOnline === true ? 'Agent Online' : agentOnline === false ? 'Agent Offline' : 'Checking...'}
          </span>
          <button
            type="button"
            className={`btn btn-sm ${voiceEnabled ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setVoiceEnabled((v) => !v)}
          >
            Voice {voiceEnabled ? 'On' : 'Off'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearChat} disabled={busy}>
            Clear chat
          </button>
        </div>
      </div>

      <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>

      {agentOnline === false && (
        <Alert type="warn">
          Agent server is not reachable at <code>{getAgentBaseUrl()}</code>. Start <code>crm-agent</code> with{' '}
          <code>.venv/bin/uvicorn app.main:app --port 8001 --reload</code>.
        </Alert>
      )}

      <div className="panel chat-box">
        <div className="chat-messages">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <p style={{ fontWeight: 600, marginBottom: 6 }}>Ask anything about {shop.name}</p>
              <p className="list-row-meta" style={{ marginBottom: 14 }}>
                Your logged-in JWT is automatically sent in the <code>Authorization: Bearer</code> header to <code>crm-agent</code>.
              </p>
              <div className="chat-chips">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={busy}
                    onClick={() => handleSend(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const navTarget = m.uiAction?.screen ? resolveRoute(shopId, m.uiAction.screen) : null
              return (
                <div key={m.id} className={`chat-row ${m.role === 'user' ? 'chat-row-user' : 'chat-row-assistant'}`}>
                  <div className={`chat-bubble ${m.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-assistant'}`}>
                    <div className="chat-text">{m.text}</div>

                    {m.role === 'assistant' && m.text && (
                      <div style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '2px 8px', minHeight: 28, fontSize: '0.8rem' }}
                          onClick={() => speakText(m.text)}
                          title="Play reply audio"
                        >
                          🔊 Play
                        </button>
                      </div>
                    )}

                    {m.role === 'assistant' && m.status === 'confirmation_required' && (
                      <div className="chat-confirm-box">
                        <div className="list-row-meta" style={{ marginBottom: 6, fontWeight: 600 }}>
                          Confirmation required:
                        </div>
                        {m.pendingActions.map((act, idx) => (
                          <div key={idx} className="chat-pending-item">
                            <code>{act.tool}</code>{' '}
                            <span className="list-row-meta">{JSON.stringify(act.args)}</span>
                          </div>
                        ))}
                        {!m.resolved ? (
                          <div className="chat-confirm-actions">
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busy}
                              onClick={() => handleDecision(m.id, true)}
                            >
                              Approve &amp; Run
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              disabled={busy}
                              onClick={() => handleDecision(m.id, false)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="badge badge-muted" style={{ marginTop: 8 }}>{m.decision}</span>
                        )}
                      </div>
                    )}

                    {m.role === 'assistant' && m.uiAction?.type && m.uiAction.type !== 'NONE' && m.uiAction.type !== 'CONFIRM_DIALOG' && navTarget && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => navigate(navTarget)}
                        >
                          Open {m.uiAction.screen.replaceAll('_', ' ').toLowerCase()}
                        </button>
                      </div>
                    )}

                    {m.role === 'assistant' && m.data != null && m.status !== 'confirmation_required' && (
                      <details className="chat-data-details">
                        <summary>View tool data</summary>
                        <pre className="chat-data-pre">{JSON.stringify(m.data, null, 2)}</pre>
                      </details>
                    )}
                  </div>
                </div>
              )
            })
          )}
          {busy && (
            <div className="chat-row chat-row-assistant">
              <div className="chat-bubble chat-bubble-assistant">
                <span className="list-row-meta">Thinking...</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          className="chat-input-bar"
          onSubmit={(e) => {
            e.preventDefault()
            handleSend()
          }}
        >
          <input
            type="text"
            placeholder={listening ? 'Listening... release mic to send' : 'Type or hold mic to speak... (e.g. 2 Maggi ka bill banao)'}
            value={input}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            type="button"
            className={`btn ${listening ? 'btn-danger' : 'btn-secondary'}`}
            {...micBind}
            disabled={busy}
            title="Hold to speak, release to send"
            aria-label="Hold to speak, release to send"
            style={{ touchAction: 'none', userSelect: 'none' }}
          >
            <IconMic size={17} />
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !input.trim()}>
            <IconSend size={17} />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  )
}
