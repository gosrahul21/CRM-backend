import { useEffect, useState } from 'react'
import { NavLink, Outlet, useNavigate, useParams } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { getCached, setCached } from '../lib/cache'
import { IconBill, IconHome, IconMore, IconSparkles, IconStock } from '../components/Icons'
import { Alert } from '../components/Alert'
import { ListSkeleton } from '../components/ListSkeleton'

const NAV_ITEMS = [
  { to: 'home', label: 'Home', Icon: IconHome },
  { to: 'bill', label: 'New bill', Icon: IconBill },
  { to: 'sales', label: 'Sales', Icon: IconBill },
  { to: 'stock', label: 'Stock', Icon: IconStock },
  { to: 'assistant', label: 'AI Chat', Icon: IconSparkles },
  { to: 'more', label: 'More', Icon: IconMore },
]

export function ShopLayout() {
  const { shopId } = useParams()
  const navigate = useNavigate()
  const [shop, setShop] = useState(() => {
    const cached = getCached('shops', [])
    return cached.find((s) => String(s.id) === String(shopId)) || null
  })
  const [loading, setLoading] = useState(() => !shop)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    const cached = getCached('shops', []).find((s) => String(s.id) === String(shopId)) || null
    if (cached) {
      setShop(cached)
      setLoading(false)
    } else {
      setLoading(true)
    }
    setError('')

    apiFetch('/api/v1/shops/mine')
      .then((shops) => {
        if (!active) return
        setCached('shops', shops || [])
        const found = (shops || []).find((s) => String(s.id) === String(shopId))
        if (!found) {
          setError('Shop not found or you do not have access.')
          setShop(null)
        } else {
          setShop(found)
        }
      })
      .catch((err) => {
        if (!active || cached) return
        setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [shopId])

  if (loading) {
    return (
      <div className="standalone-page">
        <div style={{ width: '100%', maxWidth: 420 }}>
          <ListSkeleton rows={3} />
        </div>
      </div>
    )
  }

  if (error || !shop) {
    return (
      <div className="standalone-page">
        <div className="panel auth-panel">
          <Alert type="error">{error || 'Shop not found.'}</Alert>
          <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/shops')}>
            Back to Shops
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className="sidebar no-print" aria-label="Primary navigation">
        <div className="sidebar-shop">
          <div className="sidebar-shop-name" title={shop.name}>{shop.name}</div>
          <div className="sidebar-shop-sub">
            {shop.gstin ? `GSTIN: ${shop.gstin}` : 'Jharkhand Fertilizers'}
          </div>
        </div>
        <nav className="sidebar-nav">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={`/shops/${shop.id}/${to}`}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <Icon size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="app-main">
        <Outlet context={{ shop, shopId: shop.id }} />
      </main>

      <nav className="bottombar no-print" aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={`/shops/${shop.id}/${to}`}
            className={({ isActive }) => `bottombar-item${isActive ? ' active' : ''}`}
          >
            <Icon size={20} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
