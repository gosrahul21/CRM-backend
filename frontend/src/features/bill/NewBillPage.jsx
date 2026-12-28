import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { getCached, setCached } from '../../lib/cache'
import { PAYMENT_MODES, formatMoney, formatPack, formatQty } from '../../lib/format'
import { Alert } from '../../components/Alert'
import { Drawer } from '../../components/Drawer'
import { ListSkeleton } from '../../components/ListSkeleton'
import { InvoicePrint } from '../../components/InvoicePrint'
import { IconCheck } from '../../components/Icons'

const EMPTY_CUST = { id: null, phone: '', name: '', village: '', aadhaarNo: '', found: false, searched: false }

function parsePackWeight(product) {
  if (!product?.packSize) return null
  const m = String(product.packSize).trim().match(/^(\d+(?:\.\d+)?)\s*(kg|g|l|ltr|litre|ml)?$/i)
  if (!m) return null
  const num = Number(m[1])
  if (!num || num <= 0) return null
  const unit = (m[2] || '').toLowerCase()
  if (unit === 'g' || unit === 'ml') {
    return { size: num / 1000, label: unit === 'g' ? 'kg' : 'L' }
  }
  if (unit === 'l' || unit === 'ltr' || unit === 'litre') {
    return { size: num, label: 'L' }
  }
  return { size: num, label: 'kg' }
}

function roundQty3(val) {
  return Math.max(0.001, Math.round(Number(val) * 1000) / 1000)
}

export function NewBillPage() {
  const { shop, shopId } = useOutletContext()
  const location = useLocation()

  const [products, setProducts] = useState(() => getCached(`products:${shopId}`, []))
  const [loading, setLoading] = useState(() => !getCached(`products:${shopId}`))
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const [cart, setCart] = useState([])
  const [paymentMode, setPaymentMode] = useState('CASH')
  const [customer, setCustomer] = useState(() => {
    const pre = location.state?.customer
    if (pre) {
      return {
        id: pre.id,
        phone: pre.phone || '',
        name: pre.name || '',
        village: pre.village || '',
        aadhaarNo: pre.aadhaarNo || '',
        found: true,
        searched: true,
      }
    }
    return EMPTY_CUST
  })

  const [lookingUp, setLookingUp] = useState(false)
  const [savingCustomer, setSavingCustomer] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const lookupSeqRef = useRef(0)
  const lastLookedUpRef = useRef('')

  // If draft creation succeeded but confirm failed, keep draft here so retry never creates a duplicate
  const [pendingDraft, setPendingDraft] = useState(null)
  const [completedSale, setCompletedSale] = useState(null)

  // Mobile full-screen cart sheet
  const [sheetOpen, setSheetOpen] = useState(false)

  // Batch picker drawer
  const [batchPickerItem, setBatchPickerItem] = useState(null)
  const [batchOptions, setBatchOptions] = useState([])
  const [loadingBatches, setLoadingBatches] = useState(false)

  const loadProducts = async () => {
    if (!getCached(`products:${shopId}`)) setLoading(true)
    try {
      const data = await apiFetch(`/api/v1/shops/${shopId}/products`)
      setProducts(data || [])
      setCached(`products:${shopId}`, data || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProducts()
  }, [shopId])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return products
    return products.filter((p) =>
      [p.name, p.brand, p.categoryName, p.packSize].some((v) => String(v || '').toLowerCase().includes(q))
    )
  }, [products, search])

  const totals = useMemo(() => {
    return cart.reduce(
      (acc, item) => {
        const sub = item.isLoose && item.loosePrice != null
          ? Number(item.loosePrice) * Number(item.looseQty || 0)
          : Number(item.sellingPrice) * Number(item.quantity)
        const gst = (sub * Number(item.gstRate || 0)) / 100
        return {
          subtotal: acc.subtotal + sub,
          gst: acc.gst + gst,
          total: acc.total + sub + gst,
        }
      },
      { subtotal: 0, gst: 0, total: 0 }
    )
  }, [cart])

  const addProductToCart = (product) => {
    setError('')
    setCompletedSale(null)
    const packInfo = parsePackWeight(product)
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.batchId == null && !i.isLoose)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], quantity: roundQty3(next[idx].quantity + 1) }
        return next
      }
      return [
        ...prev,
        {
          key: `${product.id}-auto-${Date.now()}`,
          productId: product.id,
          name: product.name,
          categoryName: product.categoryName || '',
          packLabel: formatPack(product),
          packWeight: packInfo?.size || null,
          looseUnit: packInfo?.label || 'kg',
          isLoose: false,
          looseQty: packInfo ? packInfo.size : 1,
          allowLoose: Boolean(product.allowLoose),
          loosePrice: product.loosePrice != null ? Number(product.loosePrice) : null,
          sellingPrice: Number(product.sellingPrice),
          gstRate: Number(product.gstRate || 0),
          quantity: 1,
          batchId: null,
          batchNo: null,
        },
      ]
    })
  }

  const updateCartQty = (key, delta) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.key !== key) return i
          if (i.isLoose && i.packWeight) {
            const nextLoose = Number(i.looseQty || 0) + delta
            if (nextLoose <= 0) return { ...i, quantity: 0 }
            return { ...i, looseQty: nextLoose, quantity: roundQty3(nextLoose / i.packWeight) }
          }
          const nextQty = Number(i.quantity) + delta
          return { ...i, quantity: nextQty > 0 ? roundQty3(nextQty) : 0 }
        })
        .filter((i) => i.quantity > 0)
    )
  }

  const setCartLooseQty = (key, rawVal) => {
    const val = Number(rawVal)
    setCart((prev) =>
      prev.map((i) => {
        if (i.key !== key) return i
        if (!rawVal || Number.isNaN(val) || val <= 0) {
          return { ...i, looseQty: rawVal, quantity: 0.001 }
        }
        return { ...i, looseQty: val, quantity: i.packWeight ? roundQty3(val / i.packWeight) : roundQty3(val) }
      })
    )
  }

  const toggleLooseMode = (key) => {
    setCart((prev) =>
      prev.map((i) => {
        if (i.key !== key) return i
        const nextLoose = !i.isLoose
        if (nextLoose && i.packWeight) {
          const initialKg = Number((i.quantity * i.packWeight).toFixed(2)) || 1
          return { ...i, isLoose: true, looseQty: initialKg, quantity: roundQty3(initialKg / i.packWeight) }
        }
        const wholeBags = Math.max(1, Math.round(i.quantity))
        return { ...i, isLoose: false, quantity: wholeBags }
      })
    )
  }

  const openBatchPicker = async (item) => {
    setBatchPickerItem(item)
    setLoadingBatches(true)
    setBatchOptions([])
    try {
      const list = await apiFetch(`/api/v1/shops/${shopId}/products/${item.productId}/batches`)
      setBatchOptions((list || []).filter((b) => Number(b.quantityLeft) > 0))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingBatches(false)
    }
  }

  const selectBatchForItem = (batch) => {
    if (!batchPickerItem) return
    setCart((prev) =>
      prev.map((i) =>
        i.key === batchPickerItem.key
          ? {
              ...i,
              batchId: batch ? batch.id : null,
              batchNo: batch ? batch.batchNo : null,
            }
          : i
      )
    )
    setBatchPickerItem(null)
  }

  const handleLookupCustomer = async (overridePhone) => {
    const raw = typeof overridePhone === 'string' ? overridePhone : customer.phone
    const phone = raw.trim()
    if (!phone) {
      lastLookedUpRef.current = ''
      setCustomer(EMPTY_CUST)
      return
    }
    const seq = ++lookupSeqRef.current
    lastLookedUpRef.current = phone
    setLookingUp(true)
    setError('')
    setNotice('')
    try {
      const found = await apiFetch(`/api/v1/shops/${shopId}/customers/by-phone?phone=${encodeURIComponent(phone)}`)
      if (seq !== lookupSeqRef.current) return
      setCustomer({
        id: found.id,
        phone: found.phone,
        name: found.name,
        village: found.village || '',
        aadhaarNo: found.aadhaarNo || '',
        found: true,
        searched: true,
      })
      setNotice(`Customer selected: ${found.name}`)
    } catch {
      if (seq !== lookupSeqRef.current) return
      setCustomer((prev) => ({ ...prev, id: null, found: false, searched: true }))
      setNotice('No customer found for this phone. Enter details to save.')
    } finally {
      if (seq === lookupSeqRef.current) setLookingUp(false)
    }
  }

  // Auto-lookup with debounce once a full mobile number (>= 10 digits) is entered
  useEffect(() => {
    if (submitting || pendingDraft || customer.found) return
    const phone = customer.phone.trim()
    const digits = phone.replace(/\D/g, '')
    if (digits.length < 10 || phone === lastLookedUpRef.current) return

    const timer = setTimeout(() => {
      handleLookupCustomer(phone)
    }, 400)

    return () => clearTimeout(timer)
  }, [customer.phone, customer.found, submitting, pendingDraft])

  const handleSaveCustomer = async () => {
    if (!customer.phone.trim() || !customer.name.trim()) {
      setError('Enter both customer phone and name to save.')
      return
    }
    setSavingCustomer(true)
    setError('')
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          name: customer.name.trim(),
          phone: customer.phone.trim(),
          village: customer.village.trim() || null,
          aadhaarNo: customer.aadhaarNo.trim() || null,
        }),
      })
      setCustomer({
        id: created.id,
        phone: created.phone,
        name: created.name,
        village: created.village || '',
        aadhaarNo: created.aadhaarNo || '',
        found: true,
        searched: true,
      })
      setNotice(`Saved customer "${created.name}".`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingCustomer(false)
    }
  }

  const resolveCustomerIdBeforeSale = async () => {
    if (customer.id) return customer.id
    if (customer.phone.trim() && customer.name.trim()) {
      const created = await apiFetch(`/api/v1/shops/${shopId}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          name: customer.name.trim(),
          phone: customer.phone.trim(),
          village: customer.village.trim() || null,
          aadhaarNo: customer.aadhaarNo.trim() || null,
        }),
      })
      setCustomer({
        id: created.id,
        phone: created.phone,
        name: created.name,
        village: created.village || '',
        aadhaarNo: created.aadhaarNo || '',
        found: true,
        searched: true,
      })
      return created.id
    }
    return null
  }

  const buildSalePayload = (resolvedCustomerId = customer.id) => ({
    customerId: resolvedCustomerId || null,
    paymentMode,
    items: cart.map((i) => ({
      productId: i.productId,
      batchId: i.batchId != null ? Number(i.batchId) : null,
      quantity: i.quantity,
    })),
  })

  const confirmExistingDraft = async (draft) => {
    const confirmed = await apiFetch(
      `/api/v1/shops/${shopId}/sales/${draft.id}/confirm?paymentMode=${encodeURIComponent(paymentMode)}`,
      { method: 'POST' }
    )
    setPendingDraft(null)
    setCompletedSale(confirmed)
    // Optimistically deduct stock locally so success panel appears immediately
    const soldQtyByProduct = new Map()
    for (const item of confirmed.items || []) {
      soldQtyByProduct.set(
        item.productId,
        (soldQtyByProduct.get(item.productId) || 0) + Number(item.quantity || 0)
      )
    }
    if (soldQtyByProduct.size > 0) {
      setProducts((prev) => {
        const next = prev.map((p) => {
          const sold = soldQtyByProduct.get(p.id)
          if (!sold) return p
          return { ...p, totalStock: Math.max(0, Number(p.totalStock || 0) - sold) }
        })
        setCached(`products:${shopId}`, next)
        return next
      })
    }
    setCart([])
    setSheetOpen(false)
    // Sync latest stock in background without blocking the user
    loadProducts()
  }

  const handleSaveDraft = async () => {
    if (cart.length === 0) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const resolvedCustomerId = await resolveCustomerIdBeforeSale()
      const draft = await apiFetch(`/api/v1/shops/${shopId}/sales`, {
        method: 'POST',
        body: JSON.stringify(buildSalePayload(resolvedCustomerId)),
      })
      setCart([])
      setPendingDraft(null)
      setSheetOpen(false)
      setNotice(`Draft saved (${draft.billNo || `DRAFT-${draft.id}`}). Confirm it from Home anytime.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCompleteSale = async () => {
    if (pendingDraft) {
      setSubmitting(true)
      setError('')
      try {
        await confirmExistingDraft(pendingDraft)
      } catch (err) {
        setError(`Could not confirm draft #${pendingDraft.id}: ${err.message}. Retry confirm below without creating another bill.`)
      } finally {
        setSubmitting(false)
      }
      return
    }

    if (cart.length === 0) return
    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const resolvedCustomerId = await resolveCustomerIdBeforeSale()
      const confirmed = await apiFetch(`/api/v1/shops/${shopId}/sales/complete`, {
        method: 'POST',
        body: JSON.stringify(buildSalePayload(resolvedCustomerId)),
      })
      setPendingDraft(null)
      setCompletedSale(confirmed)
      const soldQtyByProduct = new Map()
      for (const item of confirmed.items || []) {
        soldQtyByProduct.set(
          item.productId,
          (soldQtyByProduct.get(item.productId) || 0) + Number(item.quantity || 0)
        )
      }
      if (soldQtyByProduct.size > 0) {
        setProducts((prev) => {
          const next = prev.map((p) => {
            const sold = soldQtyByProduct.get(p.id)
            if (!sold) return p
            return { ...p, totalStock: Math.max(0, Number(p.totalStock || 0) - sold) }
          })
          setCached(`products:${shopId}`, next)
          return next
        })
      }
      setCart([])
      setCustomer(EMPTY_CUST)
      lastLookedUpRef.current = ''
      setPaymentMode('CASH')
      setSheetOpen(false)
      loadProducts()
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleStartNewBill = () => {
    setCompletedSale(null)
    setPendingDraft(null)
    setCart([])
    setCustomer(EMPTY_CUST)
    setPaymentMode('CASH')
    setError('')
    setNotice('')
  }

  const cartItemCount = cart.reduce((sum, i) => sum + i.quantity, 0)

  const renderCartContent = () => (
    <>
      <div className="cart-scroll">
        {/* Customer section */}
        <div className="field" style={{ marginBottom: 10 }}>
          <label htmlFor="bill-cust-phone">Customer phone<span className="opt">(blank = walk-in)</span></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              id="bill-cust-phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={customer.phone}
              disabled={submitting || Boolean(pendingDraft)}
              onChange={(e) => setCustomer({ ...customer, phone: e.target.value, id: null, found: false, searched: false })}
            />
            <button
              type="button"
              className="btn btn-secondary"
              disabled={lookingUp || submitting || Boolean(pendingDraft)}
              onClick={() => handleLookupCustomer()}
            >
              {lookingUp ? 'Finding...' : 'Find'}
            </button>
          </div>
        </div>

        {customer.found && (
          <div className="alert alert-success" style={{ marginBottom: 10 }}>
            <span>
              <strong>{customer.name}</strong>
              {customer.village ? ` · ${customer.village}` : ''}
            </span>
            <button
              type="button"
              className="alert-close"
              aria-label="Clear customer"
              onClick={() => setCustomer(EMPTY_CUST)}
            >
              ×
            </button>
          </div>
        )}

        {!customer.found && customer.searched && (
          <div className="panel panel-pad" style={{ marginBottom: 12, background: 'var(--surface-muted)' }}>
            <div className="form-stack" style={{ gap: 10 }}>
              <div className="field">
                <label htmlFor="bill-cust-name">Customer name<span className="req">*</span></label>
                <input
                  id="bill-cust-name"
                  placeholder="Full name"
                  value={customer.name}
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                />
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="bill-cust-village">Village<span className="opt">(optional)</span></label>
                  <input
                    id="bill-cust-village"
                    placeholder="Village"
                    value={customer.village}
                    onChange={(e) => setCustomer({ ...customer, village: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="bill-cust-aadhaar">Aadhaar<span className="opt">(optional)</span></label>
                  <input
                    id="bill-cust-aadhaar"
                    placeholder="12 digits"
                    value={customer.aadhaarNo}
                    onChange={(e) => setCustomer({ ...customer, aadhaarNo: e.target.value })}
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={savingCustomer}
                onClick={handleSaveCustomer}
              >
                {savingCustomer ? 'Saving...' : 'Save customer'}
              </button>
            </div>
          </div>
        )}

        {/* Cart items */}
        <div className="section-title" style={{ marginTop: 8 }}>
          Items ({cartItemCount})
        </div>

        {cart.length === 0 ? (
          <div className="state-box" style={{ padding: '18px 8px' }}>
            Add products from the list to build a bill.
          </div>
        ) : (
          cart.map((item) => {
            const lineSub = item.isLoose && item.loosePrice != null
              ? Number(item.loosePrice) * Number(item.looseQty || 0)
              : item.sellingPrice * item.quantity
            const lineTotal = lineSub + (lineSub * item.gstRate) / 100
            return (
              <div key={item.key} className="cart-item">
                <div className="cart-item-top">
                  <div className="list-row-main">
                    <span className="list-row-title">{item.categoryName || item.name}</span>
                    <span className="list-row-meta">
                      {item.categoryName ? `${item.name} · ` : ''}
                      {item.isLoose && item.packWeight
                        ? item.loosePrice != null
                          ? `${formatMoney(item.loosePrice)}/${item.looseUnit} × ${item.looseQty || 0} ${item.looseUnit} (${formatQty(item.quantity)} bag)${Number(item.gstRate || 0) > 0 ? ` · GST ${item.gstRate}%` : ''}`
                          : `${item.looseQty || 0} ${item.looseUnit} (${formatQty(item.quantity)} bag)${Number(item.gstRate || 0) > 0 ? ` · GST ${item.gstRate}%` : ''}`
                        : `${formatMoney(item.sellingPrice)} × ${formatQty(item.quantity)}${Number(item.gstRate || 0) > 0 ? ` · GST ${item.gstRate}%` : ''}`}
                    </span>
                  </div>
                  <strong>{formatMoney(lineTotal)}</strong>
                </div>
                <div className="cart-item-controls">
                  {item.isLoose && item.packWeight ? (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        aria-label={`Loose quantity in ${item.looseUnit} for ${item.name}`}
                        value={item.looseQty}
                        disabled={submitting || Boolean(pendingDraft)}
                        onChange={(e) => setCartLooseQty(item.key, e.target.value)}
                        style={{ width: 84, minHeight: 38, padding: '0 8px' }}
                      />
                      <span className="hint" style={{ fontWeight: 600 }}>{item.looseUnit}</span>
                    </div>
                  ) : (
                    <div className="qty-stepper">
                      <button
                        type="button"
                        aria-label={`Decrease quantity for ${item.name}`}
                        disabled={submitting || Boolean(pendingDraft)}
                        onClick={() => updateCartQty(item.key, -1)}
                      >
                        −
                      </button>
                      <span>{formatQty(item.quantity)}</span>
                      <button
                        type="button"
                        aria-label={`Increase quantity for ${item.name}`}
                        disabled={submitting || Boolean(pendingDraft)}
                        onClick={() => updateCartQty(item.key, 1)}
                      >
                        +
                      </button>
                    </div>
                  )}
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                    {item.packWeight && (
                      <button
                        type="button"
                        className="batch-link"
                        disabled={submitting || Boolean(pendingDraft)}
                        onClick={() => toggleLooseMode(item.key)}
                      >
                        {item.isLoose ? 'Full bag' : `Loose (${item.looseUnit})`}
                      </button>
                    )}
                    <button
                      type="button"
                      className="batch-link"
                      disabled={submitting || Boolean(pendingDraft)}
                      onClick={() => openBatchPicker(item)}
                    >
                      Batch: {item.batchNo || 'auto'}. Change
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Cart footer */}
      <div className="cart-footer">
        <div className="summary-line">
          <span>Subtotal</span>
          <span>{formatMoney(totals.subtotal)}</span>
        </div>
        {Number(totals.gst || 0) > 0 && (
          <div className="summary-line">
            <span>GST</span>
            <span>{formatMoney(totals.gst)}</span>
          </div>
        )}
        <div className="summary-total">
          <span>Total</span>
          <span>{formatMoney(totals.total)}</span>
        </div>

        <div className="pay-grid" role="radiogroup" aria-label="Payment mode">
          {PAYMENT_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={paymentMode === m.value}
              className={`pay-btn${paymentMode === m.value ? ' active' : ''}`}
              disabled={submitting}
              onClick={() => setPaymentMode(m.value)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {pendingDraft && (
          <div className="alert alert-warn" style={{ marginBottom: 10 }}>
            <span>Draft #{pendingDraft.id} is saved. Retry confirm to avoid a duplicate bill.</span>
          </div>
        )}

        <div className="cart-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={submitting || cart.length === 0 || Boolean(pendingDraft)}
            onClick={handleSaveDraft}
          >
            {submitting && !pendingDraft ? 'Saving...' : 'Save draft'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={submitting || (cart.length === 0 && !pendingDraft)}
            onClick={handleCompleteSale}
          >
            {submitting
              ? 'Processing...'
              : pendingDraft
                ? 'Retry confirm'
                : 'Complete sale'}
          </button>
        </div>
      </div>
    </>
  )

  return (
    <>
      <div className="no-print">
        <div className="page-header">
          <div>
            <h1>New bill</h1>
            <p className="page-subtitle">Tap products to add them to the bill</p>
          </div>
        </div>

        <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
        <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

        {completedSale && (
          <div className="panel panel-pad" style={{ marginBottom: 18, borderColor: '#bbf7d0', background: 'var(--primary-soft)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div style={{ width: 40, height: 40, borderRadius: 999, background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <IconCheck size={20} />
              </div>
              <div>
                <h2 style={{ color: 'var(--primary-soft-text)' }}>Sale completed</h2>
                <p className="hint" style={{ color: 'var(--primary-soft-text)' }}>
                  Bill <strong>{completedSale.billNo || `INV-${completedSale.id}`}</strong> · Total <strong>{formatMoney(completedSale.grandTotal)}</strong>
                </p>
              </div>
            </div>
            <div className="list-row-actions">
              <button type="button" className="btn btn-primary" onClick={handleStartNewBill}>
                New bill
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                Print invoice
              </button>
            </div>
          </div>
        )}

        <div className="pos-layout">
          {/* Product list */}
          <div>
            <div className="toolbar">
              <div className="search-wrap" style={{ maxWidth: '100%' }}>
                <input
                  type="search"
                  aria-label="Search products"
                  placeholder="Search product name, brand, or category..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {loading ? (
              <ListSkeleton rows={5} />
            ) : filteredProducts.length === 0 ? (
              <div className="panel state-box">
                {search ? 'No products match your search.' : 'No products in stock yet. Add one from Stock.'}
              </div>
            ) : (
              <div className="panel list">
                {filteredProducts.map((p) => {
                  const stock = Number(p.totalStock || 0)
                  return (
                    <div key={p.id} className="list-row">
                      <div className="list-row-main">
                        <span className="list-row-title">{p.categoryName || p.name}</span>
                        <span className="list-row-meta">
                          {[p.categoryName ? p.name : null, p.brand && p.brand.toLowerCase() !== String(p.name || '').toLowerCase() ? p.brand : null, formatPack(p)].filter(Boolean).join(' · ')} · Stock: <strong>{formatQty(stock)}</strong>
                          {p.allowLoose && p.loosePrice != null && (
                            <> · Loose: <strong>{formatMoney(p.loosePrice)}/{p.packUnit || 'unit'}</strong></>
                          )}
                          {stock <= 0 && <> · <span style={{ color: 'var(--danger)', fontWeight: 600 }}>Out of stock</span></>}
                        </span>
                      </div>
                      <div className="list-row-actions">
                        <strong style={{ marginRight: 6 }}>{formatMoney(p.sellingPrice)}</strong>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={Boolean(pendingDraft) || submitting}
                          onClick={() => addProductToCart(p)}
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Desktop Cart Panel */}
          <aside className="cart-panel desktop-cart" aria-label="Current bill">
            <div className="panel-header">
              <h2>Current bill</h2>
              {customer.found && <span className="badge badge-green">{customer.name}</span>}
            </div>
            {renderCartContent()}
          </aside>
        </div>

        {/* Mobile View Bill bar */}
        {(cart.length > 0 || pendingDraft) && (
          <div className="mobile-bill-bar">
            <button
              type="button"
              className="btn btn-primary btn-block"
              style={{ justifyContent: 'space-between', padding: '0 18px' }}
              onClick={() => setSheetOpen(true)}
            >
              <span>View bill ({cartItemCount})</span>
              <span>{formatMoney(totals.total)}</span>
            </button>
          </div>
        )}

        {/* Mobile Full-screen Cart Sheet */}
        <Drawer
          open={sheetOpen}
          title="Current bill"
          onClose={() => setSheetOpen(false)}
        >
          <div style={{ margin: '-18px -20px', display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
            {renderCartContent()}
          </div>
        </Drawer>

        {/* Batch Picker Drawer (no expiry validation/blocking per user request) */}
        <Drawer
          open={Boolean(batchPickerItem)}
          title={batchPickerItem ? `Select batch — ${batchPickerItem.name}` : 'Select batch'}
          onClose={() => setBatchPickerItem(null)}
        >
          <p className="hint" style={{ marginBottom: 14 }}>
            Automatic selection picks the earliest-expiring available batch (FEFO).
          </p>
          <div className="panel list">
            <button
              type="button"
              className="list-row"
              style={{ width: '100%', background: batchPickerItem?.batchId == null ? 'var(--primary-soft)' : 'var(--surface)', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer' }}
              onClick={() => selectBatchForItem(null)}
            >
              <div className="list-row-main">
                <span className="list-row-title">Auto (FEFO)</span>
                <span className="list-row-meta">Pick earliest available batch automatically</span>
              </div>
              {batchPickerItem?.batchId == null && <span className="badge badge-green">Selected</span>}
            </button>

            {loadingBatches ? (
              <div className="state-box">Loading batches...</div>
            ) : batchOptions.length === 0 ? (
              <div className="state-box">No batches with available stock.</div>
            ) : (
              batchOptions.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className="list-row"
                  style={{ width: '100%', background: batchPickerItem?.batchId === b.id ? 'var(--primary-soft)' : 'var(--surface)', border: 'none', borderBottom: '1px solid var(--border)', textAlign: 'left', cursor: 'pointer' }}
                  onClick={() => selectBatchForItem(b)}
                >
                  <div className="list-row-main">
                    <span className="list-row-title"><code>{b.batchNo}</code></span>
                    <span className="list-row-meta">
                      Qty left: <strong>{formatQty(b.quantityLeft)}</strong>
                      {b.expiryDate ? ` · Expiry: ${b.expiryDate}` : ''}
                    </span>
                  </div>
                  {batchPickerItem?.batchId === b.id && <span className="badge badge-green">Selected</span>}
                </button>
              ))
            )}
          </div>
        </Drawer>
      </div>

      <InvoicePrint shop={shop} sale={completedSale} customerName={customer.name} />
    </>
  )
}
