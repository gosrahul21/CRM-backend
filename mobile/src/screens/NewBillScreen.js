import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { PAYMENT_MODES, formatMoney, formatPack, formatQty } from '../lib/format';
import { AlertBanner, Badge, Button, EmptyState, Field } from '../components/UI';
import { colors, radius } from '../theme';

export default function NewBillScreen({ route }) {
  const { shopId } = useShop();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [cart, setCart] = useState([]);
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [customer, setCustomer] = useState(
    route?.params?.customer || null
  );
  const [phoneInput, setPhoneInput] = useState(route?.params?.customer?.phone || '');
  const [customerName, setCustomerName] = useState(route?.params?.customer?.name || '');

  const [cartOpen, setCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadProducts = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/api/v1/shops/${shopId}/products`);
      setProducts(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (route?.params?.customer) {
      setCustomer(route.params.customer);
      setPhoneInput(route.params.customer.phone || '');
      setCustomerName(route.params.customer.name || '');
    }
  }, [route?.params?.customer]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.brand, p.categoryName, p.packSize].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    );
  }, [products, search]);

  const totals = useMemo(
    () =>
      cart.reduce(
        (acc, item) => {
          const sub = Number(item.sellingPrice) * Number(item.quantity);
          const gst = (sub * Number(item.gstRate || 0)) / 100;
          return {
            count: acc.count + Number(item.quantity),
            subtotal: acc.subtotal + sub,
            gst: acc.gst + gst,
            total: acc.total + sub + gst,
          };
        },
        { count: 0, subtotal: 0, gst: 0, total: 0 }
      ),
    [cart]
  );

  const addToCart = (product) => {
    setError('');
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          categoryName: product.categoryName || '',
          sellingPrice: Number(product.sellingPrice || 0),
          gstRate: Number(product.gstRate || 0),
          quantity: 1,
          unit: product.unit,
        },
      ];
    });
  };

  const updateQty = (productId, delta) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const handleCheckout = async (confirmNow) => {
    if (cart.length === 0) {
      setError('Add at least one item to the bill.');
      return;
    }
    setSubmitting(true);
    setError('');
    setNotice('');
    try {
      let customerId = customer?.id || null;
      if (!customerId && phoneInput.trim() && customerName.trim()) {
        const createdCust = await apiFetch(`/api/v1/shops/${shopId}/customers`, {
          method: 'POST',
          body: JSON.stringify({
            phone: phoneInput.trim(),
            name: customerName.trim(),
          }),
        });
        customerId = createdCust.id;
      }

      const payload = {
        customerId,
        items: cart.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.sellingPrice,
        })),
      };

      const draft = await apiFetch(`/api/v1/shops/${shopId}/sales`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (confirmNow) {
        const confirmed = await apiFetch(
          `/api/v1/shops/${shopId}/sales/${draft.id}/confirm?paymentMode=${encodeURIComponent(
            paymentMode
          )}`,
          { method: 'POST' }
        );
        setNotice(`Bill ${confirmed.billNo || `INV-${confirmed.id}`} confirmed!`);
      } else {
        setNotice(`Draft ${draft.billNo || `DRAFT-${draft.id}`} saved.`);
      }
      setCart([]);
      setCustomer(null);
      setPhoneInput('');
      setCustomerName('');
      setPaymentMode('CASH');
      setCartOpen(false);
      await loadProducts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>New bill</Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search products, brand..."
          placeholderTextColor="#7c8b80"
          style={styles.search}
        />
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 16, paddingBottom: cart.length ? 96 : 24 }}
          ListEmptyComponent={<EmptyState message="No products found." />}
          renderItem={({ item }) => {
            const stock = Number(item.totalStock || 0);
            const inCart = cart.find((c) => c.productId === item.id);
            return (
              <TouchableOpacity
                style={styles.prodRow}
                activeOpacity={0.75}
                onPress={() => addToCart(item)}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTitleWrap}>
                    <Text style={styles.prodTitle}>{item.categoryName || item.name}</Text>
                    {inCart ? (
                      <Badge label={`×${inCart.quantity}`} tone="green" />
                    ) : null}
                  </View>
                  <Text style={styles.prodMeta}>
                    {item.categoryName ? `${item.name} · ` : ''}{formatPack(item)} · Stock: {formatQty(stock)}
                    {item.allowLoose && item.loosePrice != null
                      ? ` · Loose: ${formatMoney(item.loosePrice)}/${item.packUnit || 'unit'}`
                      : ''}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.prodPrice}>{formatMoney(item.sellingPrice)}</Text>
                  <Text style={styles.addText}>+ Add</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {cart.length > 0 ? (
        <TouchableOpacity
          style={styles.cartBar}
          activeOpacity={0.85}
          onPress={() => setCartOpen(true)}
        >
          <View>
            <Text style={styles.cartBarCount}>
              {cart.length} item{cart.length === 1 ? '' : 's'} ({totals.count} qty)
            </Text>
            <Text style={styles.cartBarTotal}>{formatMoney(totals.total)}</Text>
          </View>
          <Text style={styles.cartBarBtn}>Review bill →</Text>
        </TouchableOpacity>
      ) : null}

      <Modal visible={cartOpen} animationType="slide">
        <SafeAreaView style={styles.page}>
          <View style={styles.modalHeader}>
            <Text style={styles.title}>Current bill</Text>
            <Button
              title="Close"
              size="sm"
              variant="secondary"
              onPress={() => setCartOpen(false)}
            />
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

            <View style={styles.panel}>
              {cart.map((item, idx) => (
                <View
                  key={item.productId}
                  style={[styles.cartRow, idx === cart.length - 1 && { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.prodTitle}>{item.categoryName || item.name}</Text>
                    <Text style={styles.prodMeta}>
                      {item.categoryName ? `${item.name} · ` : ''}
                      {formatMoney(item.sellingPrice)} each
                      {Number(item.gstRate || 0) > 0 ? ` · GST ${item.gstRate}%` : ''}
                    </Text>
                  </View>
                  <View style={styles.stepper}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => updateQty(item.productId, -1)}
                    >
                      <Text style={styles.stepText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepVal}>{item.quantity}</Text>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() => updateQty(item.productId, 1)}
                    >
                      <Text style={styles.stepText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>

            <Text style={styles.sectionTitle}>Customer (optional)</Text>
            <Field
              label="Phone"
              value={phoneInput}
              onChangeText={(v) => {
                setPhoneInput(v);
                if (customer) setCustomer(null);
              }}
              keyboardType="phone-pad"
              placeholder="10-digit phone"
            />
            <Field
              label="Name"
              value={customerName}
              onChangeText={(v) => {
                setCustomerName(v);
                if (customer) setCustomer(null);
              }}
              placeholder="Walk-in if empty"
            />

            <Text style={styles.sectionTitle}>Payment mode</Text>
            <View style={styles.payGrid}>
              {PAYMENT_MODES.map((m) => (
                <TouchableOpacity
                  key={m.value}
                  style={[styles.payBtn, paymentMode === m.value && styles.payBtnActive]}
                  onPress={() => setPaymentMode(m.value)}
                >
                  <Text
                    style={[
                      styles.payBtnText,
                      paymentMode === m.value && styles.payBtnTextActive,
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.summaryBox}>
              <View style={styles.summaryLine}>
                <Text style={styles.summaryLabel}>Subtotal</Text>
                <Text style={styles.summaryLabel}>{formatMoney(totals.subtotal)}</Text>
              </View>
              {Number(totals.gst || 0) > 0 ? (
                <View style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>GST</Text>
                  <Text style={styles.summaryLabel}>{formatMoney(totals.gst)}</Text>
                </View>
              ) : null}
              <View style={styles.summaryTotalLine}>
                <Text style={styles.totalText}>Total</Text>
                <Text style={styles.totalText}>{formatMoney(totals.total)}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <Button
                title="Save draft"
                variant="secondary"
                disabled={submitting}
                onPress={() => handleCheckout(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Confirm bill"
                loading={submitting}
                onPress={() => handleCheckout(true)}
                style={{ flex: 1.4 }}
              />
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 16, paddingBottom: 10, gap: 10 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  search: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 15,
  },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    padding: 14,
    marginBottom: 8,
    gap: 10,
  },
  rowTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  prodTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  prodMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  prodPrice: { fontSize: 15, fontWeight: '700', color: colors.text },
  addText: { fontSize: 12, fontWeight: '600', color: colors.primary, marginTop: 2 },
  cartBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
    backgroundColor: colors.sidebar,
    borderRadius: radius.panel,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cartBarCount: { fontSize: 12, color: 'rgba(255,255,255,0.8)' },
  cartBarTotal: { fontSize: 18, fontWeight: '700', color: colors.white },
  cartBarBtn: { fontSize: 15, fontWeight: '700', color: colors.white },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    overflow: 'hidden',
  },
  cartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  stepBtn: {
    width: 34,
    height: 34,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontSize: 18, fontWeight: '600', color: colors.text },
  stepVal: { minWidth: 32, textAlign: 'center', fontWeight: '600', color: colors.text },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: colors.muted,
    marginTop: 18,
    marginBottom: 8,
  },
  payGrid: { flexDirection: 'row', gap: 6 },
  payBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  payBtnText: { fontSize: 13, fontWeight: '600', color: colors.text },
  payBtnTextActive: { color: colors.primarySoftText },
  summaryBox: {
    marginTop: 16,
    padding: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
  },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  summaryLabel: { fontSize: 14, color: colors.muted },
  summaryTotalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    marginTop: 6,
  },
  totalText: { fontSize: 18, fontWeight: '700', color: colors.text },
});
