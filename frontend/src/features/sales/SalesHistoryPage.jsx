import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { getCached, setCached } from '../../lib/cache'
import { formatDateTime, formatMoney, formatQty } from '../../lib/format'
import { Alert } from '../../components/Alert'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ListSkeleton } from '../../components/ListSkeleton'
import { InvoicePrint } from '../../components/InvoicePrint'

const STATUS_FILTERS = ['ALL', 'CONFIRMED', 'DRAFT', 'CANCELLED']

export function SalesHistoryPage() {
  const { shop, shopId } = useOutletContext()
  const navigate = useNavigate()

  const [sales, setSales] = useState(() => getCached(`sales:${shopId}`, []))
  const [customers, setCustomers] = useState(() => getCached(`customers:${shopId}`, []))
  const [loading, setLoading] = useState(() => !getCached(`sales:${shopId}`))
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [expandedId, setExpandedId] = useState(null)
  const [printSale, setPrintSale] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    if (!getCached(`sales:${shopId}`)) setLoading(true)
    Promise.all([
      apiFetch(`/api/v1/shops/${shopId}/sales`),
      apiFetch(`/api/v1/shops/${shopId}/customers`).catch(() => []),
    ])
      .then(([saleList, custList]) => {
        if (!active) return
        setSales(saleList || [])
        setCustomers(custList || [])
        setCached(`sales:${shopId}`, saleList || [])
        setCached(`customers:${shopId}`, custList || [])
      })
      .catch((err) => { if (active) setError(err.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [shopId])

  const customerMap = useMemo(() => {
    const map = new Map()
    for (const c of customers) map.set(c.id, c)
    return map
  }, [customers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sales.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false
      if (!q) return true
      const cust = s.customerId ? customerMap.get(s.customerId) : null
      const haystack = [
        s.billNo,
        `DRAFT-${s.id}`,
        `INV-${s.id}`,
        s.status,
        cust?.name,
        cust?.phone,
        ...(s.items || []).flatMap((i) => [i.productName, i.categoryName]),
      ]
      return haystack.some((v) => String(v || '').toLowerCase().includes(q))
    })
  }, [sales, statusFilter, search, customerMap])

  const handlePrint = (sale) => {
    setPrintSale(sale)
    setTimeout(() => window.print(), 80)
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)
    setError('')
    setNotice('')
    try {
      const updated = await apiFetch(`/api/v1/shops/${shopId}/sales/${cancelTarget.id}/cancel`, {
        method: 'POST',
      })
      setSales((prev) => {
        const next = prev.map((s) => (s.id === updated.id ? updated : s))
        setCached(`sales:${shopId}`, next)
        return next
      })
      setNotice(`Bill ${updated.billNo || `INV-${updated.id}`} cancelled and stock restored.`)
      setCancelTarget(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setCancelling(false)
    }
  }

  return (
    <>
      <div className="no-print">
        <div className="page-header">
          <div>
            <h1>Sales history</h1>
            <p className="page-subtitle">{shop.name} · All bills and drafts</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => navigate(`/shops/${shopId}/bill`)}>
            New bill
          </button>
        </div>

        <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
        <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

        <div className="toolbar">
          <div className="search-wrap">
            <input
              type="search"
              aria-label="Search sales"
              placeholder="Search bill no, customer, or product..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="list-row-actions" style={{ flexWrap: 'wrap' }}>
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-sm ${statusFilter === st ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <ListSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <div className="panel state-box">
            {search || statusFilter !== 'ALL' ? 'No bills match your filter.' : 'No sales recorded yet.'}
          </div>
        ) : (
          <div className="panel list">
            {filtered.map((s) => {
              const cust = s.customerId ? customerMap.get(s.customerId) : null
              const isExpanded = expandedId === s.id
              return (
                <div key={s.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <div className="list-row" style={{ borderBottom: 'none' }}>
                    <div className="list-row-main">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="list-row-title">{s.billNo || `DRAFT-${s.id}`}</span>
                        <span
                          className={`badge ${
                            s.status === 'CONFIRMED'
                              ? 'badge-green'
                              : s.status === 'DRAFT'
                                ? 'badge-warn'
                                : 'badge-muted'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      <span className="list-row-meta">
                        {cust ? `${cust.name} (${cust.phone})` : 'Walk-in'}
                        {' · '}
                        {formatDateTime(s.confirmedAt)}
                        {' · '}
                        {(s.items || []).length} item{(s.items || []).length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="list-row-actions">
                      <strong>{formatMoney(s.grandTotal)}</strong>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setExpandedId(isExpanded ? null : s.id)}
                      >
                        {isExpanded ? 'Hide' : 'Items'}
                      </button>
                      {s.status === 'CONFIRMED' && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handlePrint(s)}>
                          Print
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="batch-panel">
                      {(s.items || []).length === 0 ? (
                        <p className="hint">No items found for this bill.</p>
                      ) : (
                        <div className="panel list">
                          {s.items.map((item) => (
                            <div key={item.id} className="list-row" style={{ padding: '10px 14px' }}>
                              <div className="list-row-main">
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <span className="list-row-title">{item.productName}</span>
                                  {item.categoryName && (
                                    <span className="badge badge-muted">{item.categoryName}</span>
                                  )}
                                </div>
                                <span className="list-row-meta">
                                  Batch: <code>{item.batchNo}</code> · {formatQty(item.quantity)} × {formatMoney(item.unitPrice)} · GST {item.gstRate}%
                                </span>
                              </div>
                              <strong>{formatMoney(item.lineTotal)}</strong>
                            </div>
                          ))}
                        </div>
                      )}
                      {s.status === 'CONFIRMED' && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ color: 'var(--danger)' }}
                            onClick={() => setCancelTarget(s)}
                          >
                            Cancel sale
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <InvoicePrint
        shop={shop}
        sale={printSale}
        customerName={printSale?.customerId ? customerMap.get(printSale.customerId)?.name || `Customer #${printSale.customerId}` : 'Walk-in'}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel sale?"
        message={`Bill ${cancelTarget?.billNo || `INV-${cancelTarget?.id}`} will be marked CANCELLED and its stock will be restored to batches.`}
        confirmLabel="Yes, cancel sale"
        danger
        loading={cancelling}
        onCancel={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </>
  )
}
