import { useEffect, useMemo, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { getCached, setCached } from '../../lib/cache'
import { PACK_UNITS_BY_UNIT, UNITS, formatMoney, formatPack, formatQty } from '../../lib/format'
import { Alert } from '../../components/Alert'
import { Drawer } from '../../components/Drawer'
import { ListSkeleton } from '../../components/ListSkeleton'

const EMPTY_PRODUCT = {
  categoryId: '',
  name: '',
  brand: '',
  unit: 'BAG',
  packQuantity: '',
  packUnit: 'KG',
  allowLoose: false,
  loosePrice: '',
  sellingPrice: '',
  gstIncluded: true,
  gstRate: '5',
  lowStockLevel: '0',
  subsidised: false,
}

const EMPTY_BATCH = {
  batchNo: '',
  quantity: '',
  costPrice: '',
  expiryDate: '',
}

export function StockPage() {
  const { shopId } = useOutletContext()
  const location = useLocation()

  const [products, setProducts] = useState(() => getCached(`products:${shopId}`, []))
  const [categories, setCategories] = useState(() => getCached(`categories:${shopId}`, []))
  const [loading, setLoading] = useState(() => !getCached(`products:${shopId}`))
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Expanded batch viewing
  const [expandedId, setExpandedId] = useState(null)
  const [batchesByProduct, setBatchesByProduct] = useState({})
  const [loadingBatchId, setLoadingBatchId] = useState(null)

  // Drawers: 'new-product' | 'edit-product' | 'add-stock' | null
  const [drawerMode, setDrawerMode] = useState(null)
  const [activeProduct, setActiveProduct] = useState(null)
  const [parentCatId, setParentCatId] = useState('')
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT)
  const [batchForm, setBatchForm] = useState(EMPTY_BATCH)
  const [saving, setSaving] = useState(false)

  const loadData = async () => {
    if (!getCached(`products:${shopId}`)) setLoading(true)
    try {
      const [prods, cats] = await Promise.all([
        apiFetch(`/api/v1/shops/${shopId}/products`),
        apiFetch(`/api/v1/shops/${shopId}/categories`).catch(() => []),
      ])
      setProducts(prods || [])
      setCategories(cats || [])
      setCached(`products:${shopId}`, prods || [])
      setCached(`categories:${shopId}`, cats || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [shopId])

  // Open Add Stock drawer automatically if navigated from Home low-stock item
  useEffect(() => {
    const targetId = location.state?.addStockProductId
    if (!targetId || products.length === 0) return
    const target = products.find((p) => String(p.id) === String(targetId))
    if (target) openAddStock(target)
  }, [location.state, products])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return products
    return products.filter((p) =>
      [p.name, p.brand, p.categoryName, p.packSize].some((v) => String(v || '').toLowerCase().includes(q))
    )
  }, [products, search])

  const parentCategories = categories.filter((c) => !c.parentId)
  const subcategories = categories.filter((c) => String(c.parentId) === String(parentCatId))

  const fetchBatches = async (productId) => {
    setLoadingBatchId(productId)
    try {
      const list = await apiFetch(`/api/v1/shops/${shopId}/products/${productId}/batches`)
      setBatchesByProduct((prev) => ({ ...prev, [productId]: list || [] }))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoadingBatchId(null)
    }
  }

  const toggleBatches = async (productId) => {
    if (expandedId === productId) {
      setExpandedId(null)
      return
    }
    setExpandedId(productId)
    await fetchBatches(productId)
  }

  const openNewProduct = () => {
    setError('')
    setActiveProduct(null)
    setParentCatId('')
    setProductForm(EMPTY_PRODUCT)
    setBatchForm(EMPTY_BATCH)
    setDrawerMode('new-product')
  }

  const openEditProduct = (product) => {
    setError('')
    setActiveProduct(product)
    const cat = categories.find((c) => c.id === product.categoryId)
    setParentCatId(cat?.parentId ? String(cat.parentId) : String(product.categoryId || ''))
    const prodUnit = product.unit || 'BAG'
    const allowedPackUnits = PACK_UNITS_BY_UNIT[prodUnit] || []
    setProductForm({
      categoryId: String(product.categoryId || ''),
      name: product.name || '',
      brand: product.brand || '',
      unit: prodUnit,
      packQuantity: product.packQuantity != null ? String(product.packQuantity) : '',
      packUnit: product.packUnit || allowedPackUnits[0] || '',
      allowLoose: Boolean(product.allowLoose),
      loosePrice: product.loosePrice != null ? String(product.loosePrice) : '',
      sellingPrice: String(product.sellingPrice ?? ''),
      gstIncluded: Number(product.gstRate || 0) === 0,
      gstRate: String(product.gstRate ?? '5'),
      lowStockLevel: String(product.lowStockLevel ?? '0'),
      subsidised: Boolean(product.subsidised),
    })
    setDrawerMode('edit-product')
  }

  const openAddStock = (product) => {
    setError('')
    setActiveProduct(product)
    setBatchForm(EMPTY_BATCH)
    setDrawerMode('add-stock')
  }

  const closeDrawer = () => {
    if (saving) return
    setDrawerMode(null)
    setActiveProduct(null)
  }

  const handleSaveProduct = async (e) => {
    e.preventDefault()
    if (!productForm.categoryId || !productForm.name.trim() || !productForm.sellingPrice) {
      setError('Category, product name, and selling price are required.')
      return
    }
    if (drawerMode === 'new-product' && Boolean(batchForm.quantity) !== Boolean(batchForm.costPrice)) {
      setError('Enter both quantity and cost price for initial stock, or leave both blank.')
      return
    }

    const isPiece = productForm.unit === 'PIECE'
    const hasPackQty = !isPiece && productForm.packQuantity !== '' && Number(productForm.packQuantity) > 0
    if (productForm.allowLoose && !isPiece) {
      if (!hasPackQty || !productForm.packUnit) {
        setError('Enter pack size and unit before enabling loose sale.')
        return
      }
      if (productForm.loosePrice === '' || Number(productForm.loosePrice) < 0) {
        setError('Enter a valid loose price per ' + productForm.packUnit + '.')
        return
      }
    }

    setSaving(true)
    setError('')
    try {
      const payload = {
        categoryId: Number(productForm.categoryId),
        name: productForm.name.trim(),
        brand: productForm.brand.trim() || null,
        unit: productForm.unit,
        packQuantity: hasPackQty ? Number(productForm.packQuantity) : null,
        packUnit: hasPackQty ? productForm.packUnit || null : null,
        packSize: hasPackQty && productForm.packUnit ? `${productForm.packQuantity} ${productForm.packUnit}` : null,
        allowLoose: !isPiece && Boolean(productForm.allowLoose),
        loosePrice: !isPiece && productForm.allowLoose ? Number(productForm.loosePrice) : null,
        sellingPrice: Number(productForm.sellingPrice),
        gstRate: productForm.gstIncluded ? 0 : Number(productForm.gstRate || 0),
        lowStockLevel: Number(productForm.lowStockLevel || 0),
        subsidised: Boolean(productForm.subsidised),
      }

      if (drawerMode === 'edit-product' && activeProduct) {
        const updated = await apiFetch(`/api/v1/shops/${shopId}/products/${activeProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
        setNotice(`Updated "${updated.name}".`)
      } else {
        const created = await apiFetch(`/api/v1/shops/${shopId}/products`, {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        let suffix = ''
        if (batchForm.quantity && batchForm.costPrice) {
          const b = await apiFetch(`/api/v1/shops/${shopId}/products/${created.id}/batches`, {
            method: 'POST',
            body: JSON.stringify({
              batchNo: batchForm.batchNo.trim() || null,
              quantity: Number(batchForm.quantity),
              costPrice: Number(batchForm.costPrice),
              expiryDate: batchForm.expiryDate || null,
            }),
          })
          suffix = ` with batch ${b.batchNo}`
        }
        await loadData()
        setNotice(`Added "${created.name}"${suffix}.`)
      }
      setDrawerMode(null)
      setActiveProduct(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleSaveStock = async (e) => {
    e.preventDefault()
    if (!activeProduct) return
    if (!batchForm.quantity || Number(batchForm.quantity) <= 0 || !batchForm.costPrice || Number(batchForm.costPrice) <= 0) {
      setError('Enter valid quantity and cost price.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/products/${activeProduct.id}/batches`, {
        method: 'POST',
        body: JSON.stringify({
          batchNo: batchForm.batchNo.trim() || null,
          quantity: Number(batchForm.quantity),
          costPrice: Number(batchForm.costPrice),
          expiryDate: batchForm.expiryDate || null,
        }),
      })
      await loadData()
      if (expandedId === activeProduct.id) {
        await fetchBatches(activeProduct.id)
      }
      setNotice(`Added ${formatQty(created.quantityLeft)} to batch ${created.batchNo}.`)
      setDrawerMode(null)
      setActiveProduct(null)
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
          <h1>Stock</h1>
          <p className="page-subtitle">Manage products, prices, and batch quantities</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNewProduct}>
          New product
        </button>
      </div>

      <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
      <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

      <div className="toolbar">
        <div className="search-wrap">
          <input
            type="search"
            aria-label="Search products"
            placeholder="Search products, brands, or categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="hint">{filteredProducts.length} product{filteredProducts.length === 1 ? '' : 's'}</span>
      </div>

      {loading ? (
        <ListSkeleton rows={5} />
      ) : filteredProducts.length === 0 ? (
        <div className="panel state-box">
          {search ? 'No products match your search.' : 'No products yet. Add your first product.'}
        </div>
      ) : (
        <div className="panel list">
          {filteredProducts.map((p) => {
            const stock = Number(p.totalStock || 0)
            const lowLevel = Number(p.lowStockLevel || 0)
            const isOut = stock <= 0
            const isLow = !isOut && lowLevel > 0 && stock <= lowLevel
            const isExpanded = expandedId === p.id
            const batches = batchesByProduct[p.id] || []

            return (
              <div key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                <div className="list-row" style={{ borderBottom: 'none' }}>
                  <div className="list-row-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="list-row-title">{p.categoryName || p.name}</span>
                      {isOut && <span className="badge badge-danger">Out</span>}
                      {isLow && <span className="badge badge-warn">Low stock</span>}
                      {p.subsidised && <span className="badge badge-muted">Subsidised</span>}
                    </div>
                    <span className="list-row-meta">
                      {[p.categoryName ? p.name : null, p.brand && p.brand.toLowerCase() !== String(p.name || '').toLowerCase() ? p.brand : null, formatPack(p)].filter(Boolean).join(' · ')}
                      {' · '}
                      <strong>Stock: {formatQty(stock)}</strong>
                      {' · '}
                      <strong>{formatMoney(p.sellingPrice)}/{p.unit}</strong>{Number(p.gstRate || 0) > 0 ? ` (GST ${p.gstRate}%)` : ''}
                      {p.allowLoose && p.loosePrice != null && (
                        <> · Loose: <strong>{formatMoney(p.loosePrice)}/{p.packUnit || 'unit'}</strong></>
                      )}
                    </span>
                  </div>
                  <div className="list-row-actions">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => openEditProduct(p)}>
                      Edit
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => openAddStock(p)}>
                      Add stock
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="batch-panel">
                    {loadingBatchId === p.id ? (
                      <p className="hint">Loading batches...</p>
                    ) : batches.length === 0 ? (
                      <p className="hint">No batches recorded for this product yet.</p>
                    ) : (
                      <div className="panel list">
                        {batches.map((b) => (
                          <div key={b.id} className="list-row" style={{ padding: '10px 14px' }}>
                            <div className="list-row-main">
                              <span className="list-row-title"><code>{b.batchNo}</code></span>
                              <span className="list-row-meta">
                                Cost: {formatMoney(b.costPrice)}
                                {b.expiryDate ? ` · Expiry: ${b.expiryDate}` : ''}
                              </span>
                            </div>
                            <strong>Qty: {formatQty(b.quantityLeft)}</strong>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* New / Edit Product Drawer */}
      <Drawer
        open={drawerMode === 'new-product' || drawerMode === 'edit-product'}
        title={drawerMode === 'edit-product' ? `Edit — ${activeProduct?.name || 'Product'}` : 'New product'}
        onClose={closeDrawer}
        footer={
          <>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={closeDrawer}>
              Cancel
            </button>
            <button type="submit" form="product-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : drawerMode === 'edit-product' ? 'Save changes' : 'Create product'}
            </button>
          </>
        }
      >
        <form id="product-form" className="form-stack" onSubmit={handleSaveProduct}>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="pf-category">Category<span className="req">*</span></label>
              <select
                id="pf-category"
                value={parentCatId}
                disabled={saving}
                onChange={(e) => {
                  setParentCatId(e.target.value)
                  setProductForm({ ...productForm, categoryId: e.target.value })
                }}
              >
                <option value="">Select category</option>
                {parentCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="pf-subcat">Subcategory<span className="opt">(optional)</span></label>
              <select
                id="pf-subcat"
                value={productForm.categoryId}
                disabled={saving || !parentCatId}
                onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}
              >
                <option value={parentCatId || ''}>{parentCatId ? 'Select subcategory' : 'Pick category first'}</option>
                {subcategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="pf-name">Product name<span className="req">*</span></label>
            <input
              id="pf-name"
              placeholder="e.g. Urea 46%"
              value={productForm.name}
              disabled={saving}
              onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="pf-brand">Brand<span className="opt">(optional)</span></label>
              <input
                id="pf-brand"
                placeholder="e.g. IFFCO"
                value={productForm.brand}
                disabled={saving}
                onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="pf-unit">Unit<span className="req">*</span></label>
              <select
                id="pf-unit"
                value={productForm.unit}
                disabled={saving}
                onChange={(e) => {
                  const nextUnit = e.target.value
                  const allowed = PACK_UNITS_BY_UNIT[nextUnit] || []
                  setProductForm({
                    ...productForm,
                    unit: nextUnit,
                    packUnit: allowed[0] || '',
                    packQuantity: allowed.length ? productForm.packQuantity : '',
                    allowLoose: allowed.length ? productForm.allowLoose : false,
                    loosePrice: allowed.length ? productForm.loosePrice : '',
                  })
                }}
              >
                {!UNITS.includes(productForm.unit) && (
                  <option value={productForm.unit}>{productForm.unit} (legacy — select BAG/BOTTLE/PACKET)</option>
                )}
                {UNITS.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-row-2">
            {(PACK_UNITS_BY_UNIT[productForm.unit] || []).length > 0 && (
              <div className="field">
                <label htmlFor="pf-pack">
                  Pack size<span className="opt">{productForm.allowLoose ? ' (required for loose)' : '(optional)'}</span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="pf-pack"
                    type="number"
                    min="0"
                    step="0.001"
                    placeholder={productForm.unit === 'BOTTLE' ? 'e.g. 1' : 'e.g. 45'}
                    value={productForm.packQuantity}
                    disabled={saving}
                    onChange={(e) => setProductForm({ ...productForm, packQuantity: e.target.value })}
                    style={{ flex: 1 }}
                  />
                  <select
                    aria-label="Pack unit"
                    value={productForm.packUnit}
                    disabled={saving}
                    onChange={(e) => setProductForm({ ...productForm, packUnit: e.target.value })}
                    style={{ width: 90 }}
                  >
                    {(PACK_UNITS_BY_UNIT[productForm.unit] || []).map((pu) => (
                      <option key={pu} value={pu}>{pu}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <div className="field">
              <label htmlFor="pf-price">Selling price per {productForm.unit} (₹)<span className="req">*</span></label>
              <input
                id="pf-price"
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={productForm.sellingPrice}
                disabled={saving}
                onChange={(e) => setProductForm({ ...productForm, sellingPrice: e.target.value })}
              />
            </div>
          </div>

          {(PACK_UNITS_BY_UNIT[productForm.unit] || []).length > 0 && (
            <div className="form-row-2" style={{ alignItems: 'end' }}>
              <label className="form-check" style={{ marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={productForm.allowLoose}
                  disabled={saving}
                  onChange={(e) => setProductForm({ ...productForm, allowLoose: e.target.checked })}
                />
                <span>Sell loose ({productForm.packUnit || 'unit'})</span>
              </label>
              {productForm.allowLoose && (
                <div className="field">
                  <label htmlFor="pf-loose-price">Loose price per {productForm.packUnit} (₹)<span className="req">*</span></label>
                  <input
                    id="pf-loose-price"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={productForm.loosePrice}
                    disabled={saving}
                    onChange={(e) => setProductForm({ ...productForm, loosePrice: e.target.value })}
                  />
                </div>
              )}
            </div>
          )}

          <label className="form-check">
            <input
              type="checkbox"
              checked={productForm.gstIncluded}
              disabled={saving}
              onChange={(e) => setProductForm({ ...productForm, gstIncluded: e.target.checked })}
            />
            <span>GST included in price (no extra GST)</span>
          </label>

          <div className="form-row-2">
            {!productForm.gstIncluded && (
              <div className="field">
                <label htmlFor="pf-gst">GST rate (%)<span className="req">*</span></label>
                <input
                  id="pf-gst"
                  type="number"
                  min="0"
                  step="0.01"
                  value={productForm.gstRate}
                  disabled={saving}
                  onChange={(e) => setProductForm({ ...productForm, gstRate: e.target.value })}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="pf-low">Low stock alert level</label>
              <input
                id="pf-low"
                type="number"
                min="0"
                value={productForm.lowStockLevel}
                disabled={saving}
                onChange={(e) => setProductForm({ ...productForm, lowStockLevel: e.target.value })}
              />
            </div>
          </div>

          <label className="form-check">
            <input
              type="checkbox"
              checked={productForm.subsidised}
              disabled={saving}
              onChange={(e) => setProductForm({ ...productForm, subsidised: e.target.checked })}
            />
            <span>Subsidised product</span>
          </label>

          {drawerMode === 'new-product' && (
            <>
              <div className="section-title" style={{ marginBottom: 0 }}>Initial stock batch (optional)</div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="pf-qty">Quantity</label>
                  <input
                    id="pf-qty"
                    type="number"
                    min="0"
                    placeholder="0"
                    value={batchForm.quantity}
                    disabled={saving}
                    onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-cost">Cost price (₹)</label>
                  <input
                    id="pf-cost"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={batchForm.costPrice}
                    disabled={saving}
                    onChange={(e) => setBatchForm({ ...batchForm, costPrice: e.target.value })}
                  />
                </div>
              </div>
              <div className="form-row-2">
                <div className="field">
                  <label htmlFor="pf-batch">Batch no<span className="opt">(auto if blank)</span></label>
                  <input
                    id="pf-batch"
                    placeholder="Auto-generated"
                    value={batchForm.batchNo}
                    disabled={saving}
                    onChange={(e) => setBatchForm({ ...batchForm, batchNo: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="pf-expiry">Expiry date<span className="opt">(optional)</span></label>
                  <input
                    id="pf-expiry"
                    type="date"
                    value={batchForm.expiryDate}
                    disabled={saving}
                    onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
                  />
                </div>
              </div>
            </>
          )}
        </form>
      </Drawer>

      {/* Add Stock Drawer */}
      <Drawer
        open={drawerMode === 'add-stock'}
        title={activeProduct ? `Add stock — ${activeProduct.name}` : 'Add stock'}
        onClose={closeDrawer}
        footer={
          <>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={closeDrawer}>
              Cancel
            </button>
            <button type="submit" form="stock-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Adding...' : 'Add stock'}
            </button>
          </>
        }
      >
        <form id="stock-form" className="form-stack" onSubmit={handleSaveStock}>
          <p className="hint">
            Current total stock: <strong>{formatQty(activeProduct?.totalStock)}</strong> · Selling price stays <strong>{formatMoney(activeProduct?.sellingPrice)}</strong> across all batches.
          </p>
          <div className="form-row-2">
            <div className="field">
              <label htmlFor="sf-qty">Quantity<span className="req">*</span></label>
              <input
                id="sf-qty"
                type="number"
                min="0.001"
                step="any"
                placeholder="0"
                value={batchForm.quantity}
                disabled={saving}
                onChange={(e) => setBatchForm({ ...batchForm, quantity: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="sf-cost">Cost price (₹)<span className="req">*</span></label>
              <input
                id="sf-cost"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={batchForm.costPrice}
                disabled={saving}
                onChange={(e) => setBatchForm({ ...batchForm, costPrice: e.target.value })}
                required
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="sf-batch">Batch number<span className="opt">(leave blank to auto-generate)</span></label>
            <input
              id="sf-batch"
              placeholder="Auto-generated if blank"
              value={batchForm.batchNo}
              disabled={saving}
              onChange={(e) => setBatchForm({ ...batchForm, batchNo: e.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="sf-expiry">Expiry date<span className="opt">(optional)</span></label>
            <input
              id="sf-expiry"
              type="date"
              value={batchForm.expiryDate}
              disabled={saving}
              onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
            />
          </div>
        </form>
      </Drawer>
    </div>
  )
}
