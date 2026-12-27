import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/AuthContext'
import { apiFetch } from '../../lib/api'
import { SHOP_TYPE_LABELS } from '../../lib/format'
import { Alert } from '../../components/Alert'
import { Drawer } from '../../components/Drawer'
import { ListSkeleton } from '../../components/ListSkeleton'
import { IconArrowRight, IconStore } from '../../components/Icons'

const EMPTY_SHOP = { name: '', address: '', gstin: '', shopType: 'FERTILIZER' }

export function ShopsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const previousShop = location.state?.fromShop || null

  const [shops, setShops] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_SHOP)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    apiFetch('/api/v1/shops/mine')
      .then((data) => { if (active) setShops(data || []) })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) {
      setError('Shop name is required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const created = await apiFetch('/api/v1/shops', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          address: form.address.trim(),
          gstin: form.gstin.trim(),
          shopType: form.shopType,
        }),
      })
      setShops((prev) => [...prev, created])
      setForm(EMPTY_SHOP)
      setDrawerOpen(false)
      setNotice(`Shop "${created.name}" created.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <div className="shop-picker-wrap">
        <div className="page-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-badge" style={{ marginBottom: 0 }}>
              <IconStore size={22} />
            </div>
            <div>
              <h1>Select a shop</h1>
              <p className="page-subtitle">{user?.phoneNo || 'Signed in'}</p>
            </div>
          </div>
          <div className="list-row-actions">
            {previousShop && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate(`/shops/${previousShop.id}/home`)}
              >
                Back to {previousShop.name}
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setDrawerOpen(true)}>
              New shop
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { logout(); navigate('/login', { replace: true }) }}>
              Log out
            </button>
          </div>
        </div>

        <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
        <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

        {loading ? (
          <ListSkeleton rows={3} />
        ) : shops.length === 0 ? (
          <div className="panel state-box">
            <p>No shops yet.</p>
            <button type="button" className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setDrawerOpen(true)}>
              Create your first shop
            </button>
          </div>
        ) : (
          <div className="shop-grid">
            {shops.map((s) => (
              <button
                key={s.id}
                type="button"
                className="shop-tile"
                onClick={() => navigate(`/shops/${s.id}/home`)}
              >
                <div className="list-row-main">
                  <span className="list-row-title">{s.name}</span>
                  <span className="list-row-meta">
                    {[s.address, SHOP_TYPE_LABELS[s.shopType] || s.shopType].filter(Boolean).join(' · ') || 'No address added'}
                  </span>
                </div>
                <IconArrowRight />
              </button>
            ))}
          </div>
        )}
      </div>

      <Drawer
        open={drawerOpen}
        title="Create new shop"
        onClose={() => { if (!saving) setDrawerOpen(false) }}
        footer={
          <>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setDrawerOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="create-shop-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create shop'}
            </button>
          </>
        }
      >
        <form id="create-shop-form" className="form-stack" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="shop-name">Shop name<span className="req">*</span></label>
            <input
              id="shop-name"
              name="shopName"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Kisan Agro Center"
              disabled={saving}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="shop-address">Address<span className="opt">(optional)</span></label>
            <input
              id="shop-address"
              name="shopAddress"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="City / Market road"
              disabled={saving}
            />
          </div>
          <div className="field">
            <label htmlFor="shop-gstin">GSTIN<span className="opt">(optional)</span></label>
            <input
              id="shop-gstin"
              name="shopGstin"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
              placeholder="15-character GSTIN"
              disabled={saving}
            />
          </div>
          <div className="field">
            <label htmlFor="shop-type">Shop type<span className="req">*</span></label>
            <select
              id="shop-type"
              name="shopType"
              value={form.shopType}
              onChange={(e) => setForm({ ...form, shopType: e.target.value })}
              disabled={saving}
            >
              {Object.entries(SHOP_TYPE_LABELS).map(([val, label]) => (
                <option key={val} value={val}>{label}</option>
              ))}
            </select>
          </div>
        </form>
      </Drawer>
    </div>
  )
}
