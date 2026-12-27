import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { getCached, setCached } from '../../lib/cache'
import { maskAadhaar } from '../../lib/format'
import { Alert } from '../../components/Alert'
import { Drawer } from '../../components/Drawer'
import { ListSkeleton } from '../../components/ListSkeleton'

const EMPTY_FORM = { name: '', phone: '', village: '', aadhaarNo: '' }

export function CustomersPage() {
  const { shopId } = useOutletContext()
  const navigate = useNavigate()

  const [customers, setCustomers] = useState(() => getCached(`customers:${shopId}`, []))
  const [loading, setLoading] = useState(() => !getCached(`customers:${shopId}`))
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    if (!getCached(`customers:${shopId}`)) setLoading(true)
    apiFetch(`/api/v1/shops/${shopId}/customers`)
      .then((data) => {
        if (!active) return
        setCustomers(data || [])
        setCached(`customers:${shopId}`, data || [])
      })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [shopId])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return customers
    return customers.filter((c) =>
      [c.name, c.phone, c.village, c.aadhaarNo].some((v) => String(v || '').toLowerCase().includes(q))
    )
  }, [customers, search])

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Customer name and phone are required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          village: form.village.trim() || null,
          aadhaarNo: form.aadhaarNo.trim() || null,
        }),
      })
      setCustomers((prev) => [...prev, created])
      setForm(EMPTY_FORM)
      setDrawerOpen(false)
      setNotice(`Added customer "${created.name}".`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Customers</h1>
          <p className="page-subtitle">Search buyers and start a bill in one tap</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => { setError(''); setDrawerOpen(true) }}>
          Add customer
        </button>
      </div>

      <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
      <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

      <div className="toolbar">
        <div className="search-wrap">
          <input
            type="search"
            aria-label="Search customers"
            placeholder="Search name, phone, or village..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="hint">{filtered.length} customer{filtered.length === 1 ? '' : 's'}</span>
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <div className="panel state-box">
          {search ? 'No customers match your search.' : 'No customers yet. Add your first customer.'}
        </div>
      ) : (
        <div className="panel list">
          {filtered.map((c) => (
            <div key={c.id} className="list-row">
              <div className="list-row-main">
                <span className="list-row-title">{c.name}</span>
                <span className="list-row-meta">
                  {c.phone}
                  {c.village ? ` · ${c.village}` : ''}
                  {c.aadhaarNo ? ` · Aadhaar: ${maskAadhaar(c.aadhaarNo)}` : ''}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate(`/shops/${shopId}/bill`, { state: { customer: c } })}
              >
                New bill
              </button>
            </div>
          ))}
        </div>
      )}

      <Drawer
        open={drawerOpen}
        title="Add customer"
        onClose={() => { if (!saving) setDrawerOpen(false) }}
        footer={
          <>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setDrawerOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="customer-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save customer'}
            </button>
          </>
        }
      >
        <form id="customer-form" className="form-stack" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="cf-name">Name<span className="req">*</span></label>
            <input
              id="cf-name"
              placeholder="Full name"
              value={form.name}
              disabled={saving}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="cf-phone">Phone<span className="req">*</span></label>
            <input
              id="cf-phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={form.phone}
              disabled={saving}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="cf-village">Village<span className="opt">(optional)</span></label>
            <input
              id="cf-village"
              placeholder="Village / Town"
              value={form.village}
              disabled={saving}
              onChange={(e) => setForm({ ...form, village: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="cf-aadhaar">Aadhaar (12 digits)<span className="opt">(optional)</span></label>
            <input
              id="cf-aadhaar"
              placeholder="Optional"
              value={form.aadhaarNo}
              disabled={saving}
              onChange={(e) => setForm({ ...form, aadhaarNo: e.target.value })}
            />
          </div>
        </form>
      </Drawer>
    </div>
  )
}
