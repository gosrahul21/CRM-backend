import { formatDateTime, formatMoney, formatQty } from '../lib/format'

export function InvoicePrint({ shop, sale, customerName }) {
  if (!sale) return null
  return (
    <div className="print-only" aria-hidden="true">
      <h1 style={{ fontSize: '1.4rem', marginBottom: 4 }}>{shop?.name || 'Shop Invoice'}</h1>
      <p style={{ fontSize: '0.9rem', marginBottom: 12 }}>
        {[shop?.address, shop?.gstin ? `GSTIN: ${shop.gstin}` : ''].filter(Boolean).join(' · ')}
      </p>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: 10 }}>
        <div>
          <strong>Bill No:</strong> {sale.billNo || `DRAFT-${sale.id}`}<br />
          <strong>Status:</strong> {sale.status}
        </div>
        <div style={{ textAlign: 'right' }}>
          <strong>Date:</strong> {formatDateTime(sale.confirmedAt || new Date().toISOString())}<br />
          <strong>Customer:</strong> {customerName || 'Walk-in'}
        </div>
      </div>
      <table className="print-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Batch</th>
            <th>Qty</th>
            <th>Price</th>
            <th>GST</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {(sale.items || []).map((item) => (
            <tr key={item.id}>
              <td>{item.productName}</td>
              <td>{item.batchNo}</td>
              <td>{formatQty(item.quantity)}</td>
              <td>{formatMoney(item.unitPrice)}</td>
              <td>{item.gstRate}% ({formatMoney(item.gstAmount)})</td>
              <td>{formatMoney(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ marginLeft: 'auto', maxWidth: 260, fontSize: '0.95rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
          <span>Subtotal</span><span>{formatMoney(sale.subtotal)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
          <span>GST</span><span>{formatMoney(sale.gstTotal)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '1.1rem', borderTop: '1px solid #000', paddingTop: 6 }}>
          <span>Grand Total</span><span>{formatMoney(sale.grandTotal)}</span>
        </div>
      </div>
    </div>
  )
}
