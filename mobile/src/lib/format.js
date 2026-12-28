export function formatMoney(val) {
  const n = Number(val || 0);
  return `₹${n.toLocaleString('en-IN', {
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatQty(val) {
  const n = Number(val || 0);
  if (Number.isInteger(n)) return String(n);
  return String(Number(n.toFixed(3)));
}

export function formatPack(product) {
  if (product?.packQuantity && product?.packUnit) {
    return `${formatQty(product.packQuantity)} ${product.packUnit}`;
  }
  if (!product?.packSize) return product?.unit || '—';
  const raw = String(product.packSize).trim();
  if (/[a-zA-Z]/.test(raw)) return raw;
  return product.unit ? `${raw} ${product.unit}` : raw;
}

export function maskAadhaar(val) {
  if (!val) return '—';
  const digits = String(val).replace(/\s+/g, '');
  if (digits.length < 4) return digits;
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const SHOP_TYPE_LABELS = {
  FERTILIZER: 'Fertilizer & Agro',
  GROCERY: 'Grocery & Kirana',
  PHARMACY: 'Pharmacy & Medical',
  ELECTRONICS: 'Electronics',
  HARDWARE: 'Hardware',
  GENERAL: 'General',
};

export const PAYMENT_MODES = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'CREDIT', label: 'Udhaar' },
];

export const UNITS = ['BAG', 'BOTTLE', 'PACKET', 'PIECE'];

export const PACK_UNITS_BY_UNIT = {
  BAG: ['KG', 'G'],
  PACKET: ['KG', 'G'],
  BOTTLE: ['L', 'ML'],
  PIECE: [],
};
