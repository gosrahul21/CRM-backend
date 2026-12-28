import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../app/AuthContext'
import { apiFetch } from '../../lib/api'
import { getCached, setCached } from '../../lib/cache'
import { Alert } from '../../components/Alert'
import { Drawer } from '../../components/Drawer'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ListSkeleton } from '../../components/ListSkeleton'

const EMPTY_STAFF = { name: '', phone: '', role: 'STAFF' }

export function MorePage() {
  const { shop, shopId } = useOutletContext()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [staff, setStaff] = useState(() => getCached(`staff:${shopId}`, []))
  const [loading, setLoading] = useState(() => !getCached(`staff:${shopId}`))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_STAFF)
  const [saving, setSaving] = useState(false)

  // In-app dialogs
  const [ownerConfirmOpen, setOwnerConfirmOpen] = useState(false)
  const [removeTarget, setRemoveTarget] = useState(null)
  const [removing, setRemoving] = useState(false)

  useEffect(() => {
    let active = true
    if (!getCached(`staff:${shopId}`)) setLoading(true)
    apiFetch(`/api/v1/shops/${shopId}/members`)
      .then((data) => {
        if (!active) return
        setStaff(data || [])
        setCached(`staff:${shopId}`, data || [])
      })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [shopId])

  const submitInvite = async () => {
    setSaving(true)
    setError('')
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/members`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          role: form.role,
        }),
      })
      setStaff((prev) => [...prev, created])
      setForm(EMPTY_STAFF)
      setOwnerConfirmOpen(false)
      setDrawerOpen(false)
      setNotice(`Invited "${created.name}" as ${created.role}.`)
    } catch (err) {
      setError(err.message)
      setOwnerConfirmOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const handleInviteSubmit = (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Staff name and phone are required.')
      return
    }
    if (form.role === 'OWNER') {
      setOwnerConfirmOpen(true)
      return
    }
    submitInvite()
  }

  const handleRemoveConfirm = async () => {
    if (!removeTarget) return
    setRemoving(true)
    setError('')
    try {
      await apiFetch(`/api/v1/shops/${shopId}/members/${removeTarget.id}`, {
        method: 'DELETE',
      })
      setStaff((prev) => prev.filter((m) => m.id !== removeTarget.id))
      setNotice(`Removed "${removeTarget.name}".`)
      setRemoveTarget(null)
    } catch (err) {
      setError(err.message)
      setRemoveTarget(null)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>More</h1>
          <p className="page-subtitle">{shop.name} · Staff and account</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => { setError(''); setDrawerOpen(true) }}>
          Invite staff
        </button>
      </div>

      <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
      <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

      <div className="panel list" style={{ marginBottom: 18 }}>
        <div className="list-row">
          <div className="list-row-main">
            <span className="list-row-title">Customers</span>
            <span className="list-row-meta">View and manage shop customers and udhaar</span>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/shops/${shopId}/customers`)}>
            Open
          </button>
        </div>
      </div>

      <div className="section-title" style={{ marginTop: 6 }}>Staff members</div>
      {loading ? (
        <ListSkeleton rows={3} />
      ) : staff.length === 0 ? (
        <div className="panel state-box">No staff members yet.</div>
      ) : (
        <div className="panel list">
          {staff.map((m) => (
            <div key={m.id} className="list-row">
              <div className="list-row-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span className="list-row-title">{m.name}</span>
                  <span className="badge badge-green">{m.status}</span>
                </div>
                <span className="list-row-meta">
                  {m.phone} · {m.role}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setRemoveTarget(m)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="section-title">Shop & account</div>
      <div className="panel list">
        <div className="list-row">
          <div className="list-row-main">
            <span className="list-row-title">Sales history</span>
            <span className="list-row-meta">Search and print all past bills and drafts</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate(`/shops/${shopId}/sales`)}
          >
            View all
          </button>
        </div>
        <div className="list-row">
          <div className="list-row-main">
            <span className="list-row-title">Switch shop</span>
            <span className="list-row-meta">Currently viewing {shop.name}</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => navigate('/shops', { state: { fromShop: shop } })}
          >
            Switch shop
          </button>
        </div>
        <div className="list-row">
          <div className="list-row-main">
            <span className="list-row-title">Log out</span>
            <span className="list-row-meta">{user?.phoneNo || 'Signed in account'}</span>
          </div>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => { logout(); navigate('/login', { replace: true }) }}
          >
            Log out
          </button>
        </div>
      </div>

      {/* Invite Staff Drawer */}
      <Drawer
        open={drawerOpen}
        title="Invite staff"
        onClose={() => { if (!saving) setDrawerOpen(false) }}
        footer={
          <>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setDrawerOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="invite-staff-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Inviting...' : 'Send invite'}
            </button>
          </>
        }
      >
        <form id="invite-staff-form" className="form-stack" onSubmit={handleInviteSubmit}>
          <div className="field">
            <label htmlFor="st-name">Name<span className="req">*</span></label>
            <input
              id="st-name"
              placeholder="Full name"
              value={form.name}
              disabled={saving}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="st-phone">Phone<span className="req">*</span></label>
            <input
              id="st-phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={form.phone}
              disabled={saving}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="st-role">Role<span className="req">*</span></label>
            <select
              id="st-role"
              value={form.role}
              disabled={saving}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="STAFF">STAFF</option>
              <option value="OWNER">OWNER</option>
            </select>
            <span className={`hint${form.role === 'OWNER' ? ' hint-warn' : ''}`}>
              {form.role === 'OWNER'
                ? 'Warning: OWNER has full control over billing, stock, and managing or removing staff.'
                : 'STAFF can handle day-to-day billing, customers, and inventory.'}
            </span>
          </div>
        </form>
      </Drawer>

      {/* In-app OWNER invite confirmation */}
      <ConfirmDialog
        open={ownerConfirmOpen}
        title="Invite as Owner?"
        message={`"${form.name}" will get full OWNER access to ${shop.name}, including managing and removing other staff members.`}
        confirmLabel="Invite as Owner"
        busy={saving}
        onConfirm={submitInvite}
        onCancel={() => setOwnerConfirmOpen(false)}
      />

      {/* In-app Remove staff confirmation */}
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove staff member?"
        message={`Remove ${removeTarget?.name || ''} from ${shop.name}? They will lose access to this shop.`}
        confirmLabel="Remove"
        variant="danger"
        busy={removing}
        onConfirm={handleRemoveConfirm}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  )
}
