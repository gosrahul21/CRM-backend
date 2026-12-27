import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { getCached, setCached } from '../../lib/cache'
import { PAYMENT_MODES, formatDateTime, formatMoney, formatQty } from '../../lib/format'
import { Alert } from '../../components/Alert'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ListSkeleton } from '../../components/ListSkeleton'
import { InvoicePrint } from '../../components/InvoicePrint'

export function HomePage() {
  const { shop, shopId } = useOutletContext()
  const navigate = useNavigate()

  const [report, setReport] = useState(() => getCached(`dailySales:${shopId}`, { count: 0, totalAmount: 0 }))
  const [products, setProducts] = useState(() => getCached(`products:${shopId}`, []))
  const [sales, setSales] = useState(() => getCached(`sales:${shopId}`, []))
  const [loading, setLoading] = useState(() => !getCached(`sales:${shopId}`))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [confirmModeBySale, setConfirmModeBySale] = useState({})
  const [actionBusyId, setActionBusyId] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [printSale, setPrintSale] = useState(null)

  const loadAll = async () => {
    if (!getCached(`sales:${shopId}`)) setLoading(true)
    setError('')
    try {
      const [rep, prods, saleList] = await Promise.all([
        apiFetch(`/api/v1/shops/${shopId}/reports/daily-sales`).catch(() => ({ count: 0, totalAmount: 0 })),
        apiFetch(`/api/v1/shops/${shopId}/products`).catch(() => []),
        apiFetch(`/api/v1/shops/${shopId}/sales`).catch(() => []),
      ])
      setReport(rep || { count: 0, totalAmount: 0 })
      setProducts(prods || [])
      setSales(saleList || [])
      setCached(`dailySales:${shopId}`, rep || { count: 0, totalAmount: 0 })
      setCached(`products:${shopId}`, prods || [])
      setCached(`sales:${shopId}`, saleList || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [shopId])

  const lowStockProducts = products.filter((p) => {
    const stock = Number(p.totalStock || 0)
    const low = Number(p.lowStockLevel || 0)
    return stock <= 0 || (low > 0 && stock <= low)
  })

  const draftSales = sales.filter((s) => s.status === 'DRAFT')
  const recentSales = sales.filter((s) => s.status !== 'DRAFT').slice(0, 15)

  const handleConfirmDraft = async (sale) => {
    const mode = confirmModeBySale[sale.id] || 'CASH'
    setActionBusyId(sale.id)
    setError('')
    setNotice('')
    try {
      const confirmed = await apiFetch(
        `/api/v1/shops/${shopId}/sales/${sale.id}/confirm?paymentMode=${encodeURIComponent(mode)}`,
        { method: 'POST' }
      )
      setNotice(`Bill ${confirmed.billNo || `INV-${confirmed.id}`} confirmed.`)
      await loadAll()
    } catch (err) {
      setError(err.message)
    } finally {
      setActionBusyId(null)
    }
  }

  const handleCancelSale = async () => {
    if (!cancelTarget) return
    setActionBusyId(cancelTarget.id)
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/v1/shops/${shopId}/sales/${cancelTarget.id}/cancel`, { method: 'POST' })
      setNotice(`Bill ${cancelTarget.billNo || `DRAFT-${cancelTarget.id}`} cancelled.`)
      setCancelTarget(null)
      await loadAll()
    } catch (err) {
      setError(err.message)
      setCancelTarget(null)
    } finally {
      setActionBusyId(null)
    }
  }

  const handlePrint = (sale) => {
    setPrintSale(sale)
    setTimeout(() => window.print(), 80)
  }

  return (
    <>
      <div className="no-print">
        <div className="page-header">
          <div>
            <h1>Home</h1>
            <p className="page-subtitle">{shop.name} · Daily overview</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => navigate(`/shops/${shopId}/bill`)}>
            New bill
          </button>
        </div>

        <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
        <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">Sales today</div>
            <div className="stat-value">{loading ? '—' : formatMoney(report.totalAmount)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Bills today</div>
            <div className="stat-value">{loading ? '—' : (report.count ?? 0)}</div>
          </div>
        </div>

        {/* Needs attention (low stock only — expiry checks intentionally skipped per user request) */}
        <div className="section-title">Needs attention</div>
        {loading ? (
          <ListSkeleton rows={2} />
        ) : lowStockProducts.length === 0 ? (
          <div className="panel state-box">All products are sufficiently stocked.</div>
        ) : (
          <div className="panel list">
            {lowStockProducts.map((p) => {
              const stock = Number(p.totalStock || 0)
              return (
                <div key={p.id} className="list-row">
                  <div className="list-row-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="list-row-title">{p.name}</span>
                      <span className={`badge ${stock <= 0 ? 'badge-danger' : 'badge-warn'}`}>
                        {stock <= 0 ? 'Out of stock' : 'Low stock'}
                      </span>
                    </div>
                    <span className="list-row-meta">
                      Available: <strong>{formatQty(stock)}</strong>
                      {Number(p.lowStockLevel) > 0 ? ` · Alert level: ${formatQty(p.lowStockLevel)}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => navigate(`/shops/${shopId}/stock`, { state: { addStockProductId: p.id } })}
                  >
                    Add stock
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Draft bills */}
        <div className="section-title">Draft bills ({draftSales.length})</div>
        {loading ? (
          <ListSkeleton rows={2} />
        ) : draftSales.length === 0 ? (
          <div className="panel state-box">No draft bills waiting.</div>
        ) : (
          <div className="panel list">
            {draftSales.map((s) => (
              <div key={s.id} className="list-row">
                <div className="list-row-main">
                  <span className="list-row-title">
                    {s.billNo || `DRAFT-${s.id}`} · {formatMoney(s.grandTotal)}
                  </span>
                  <span className="list-row-meta">
                    {(s.items || []).length} item{(s.items || []).length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="list-row-actions" style={{ flexWrap: 'wrap' }}>
                  <select
                    aria-label={`Payment mode for draft ${s.id}`}
                    value={confirmModeBySale[s.id] || 'CASH'}
                    disabled={actionBusyId === s.id}
                    style={{ width: 'auto', minHeight: 36, fontSize: '0.85rem' }}
                    onChange={(e) => setConfirmModeBySale((prev) => ({ ...prev, [s.id]: e.target.value }))}
                  >
                    {PAYMENT_MODES.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={actionBusyId === s.id}
                    onClick={() => handleConfirmDraft(s)}
                  >
                    {actionBusyId === s.id ? '...' : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={actionBusyId === s.id}
                    onClick={() => setCancelTarget(s)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent bills */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '22px 0 10px' }}>
          <div className="section-title" style={{ margin: 0 }}>Recent bills</div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(`/shops/${shopId}/sales`)}>
            View all
          </button>
        </div>
        {loading ? (
          <ListSkeleton rows={3} />
        ) : recentSales.length === 0 ? (
          <div className="panel state-box">No completed bills yet.</div>
        ) : (
          <div className="panel list">
            {recentSales.map((s) => (
              <div key={s.id} className="list-row">
                <div className="list-row-main">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="list-row-title">{s.billNo || `INV-${s.id}`}</span>
                    <span className={`badge ${s.status === 'CONFIRMED' ? 'badge-green' : 'badge-muted'}`}>
                      {s.status}
                    </span>
                  </div>
                  <span className="list-row-meta">
                    {formatDateTime(s.confirmedAt)} · {(s.items || []).length} item{(s.items || []).length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="list-row-actions">
                  <strong>{formatMoney(s.grandTotal)}</strong>
                  {s.status === 'CONFIRMED' && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => handlePrint(s)}>
                      Print
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <ConfirmDialog
          open={Boolean(cancelTarget)}
          title="Cancel bill?"
          message={`Cancel ${cancelTarget?.billNo || `DRAFT-${cancelTarget?.id}`}? Note: the backend currently only allows cancelling confirmed bills.`}
          confirmLabel="Cancel bill"
          variant="danger"
          busy={Boolean(cancelTarget && actionBusyId === cancelTarget.id)}
          onConfirm={handleCancelSale}
          onCancel={() => setCancelTarget(null)}
        />
      </div>

      <InvoicePrint shop={shop} sale={printSale} customerName={printSale?.customerId ? `Customer #${printSale.customerId}` : 'Walk-in'} />
    </>
  )
}
