import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { PACK_UNITS_BY_UNIT, UNITS, formatMoney, formatPack, formatQty } from '../lib/format';
import { AlertBanner, Badge, Button, EmptyState, Field } from '../components/UI';
import { colors, radius } from '../theme';

const EMPTY_PRODUCT = {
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
};
const EMPTY_BATCH = { batchNo: '', quantity: '', costPrice: '', expiryDate: '' };

export default function StockScreen({ route }) {
  const { shopId } = useShop();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [mode, setMode] = useState(null); // 'new-product' | 'add-stock' | null
  const [activeProduct, setActiveProduct] = useState(null);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT);
  const [batchForm, setBatchForm] = useState(EMPTY_BATCH);
  const [saving, setSaving] = useState(false);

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
    const targetId = route?.params?.addStockProductId;
    if (targetId && products.length > 0) {
      const found = products.find((p) => String(p.id) === String(targetId));
      if (found) {
        setActiveProduct(found);
        setBatchForm(EMPTY_BATCH);
        setMode('add-stock');
      }
    }
  }, [route?.params?.addStockProductId, products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      [p.name, p.brand, p.categoryName, p.packSize].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    );
  }, [products, search]);

  const handleSaveProduct = async () => {
    if (!productForm.name.trim() || !productForm.sellingPrice.trim()) {
      setError('Product name and selling price are required.');
      return;
    }
    const isPiece = productForm.unit === 'PIECE';
    const hasPackQty = !isPiece && productForm.packQuantity.trim() !== '' && Number(productForm.packQuantity) > 0;
    if (productForm.allowLoose && !isPiece) {
      if (!hasPackQty || !productForm.packUnit) {
        setError('Enter pack size and unit before enabling loose sale.');
        return;
      }
      if (productForm.loosePrice.trim() === '' || Number(productForm.loosePrice) < 0) {
        setError(`Enter a valid loose price per ${productForm.packUnit}.`);
        return;
      }
    }

    setSaving(true);
    setError('');
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/products`, {
        method: 'POST',
        body: JSON.stringify({
          name: productForm.name.trim(),
          brand: productForm.brand.trim() || null,
          unit: productForm.unit,
          packQuantity: hasPackQty ? Number(productForm.packQuantity) : null,
          packUnit: hasPackQty ? productForm.packUnit || null : null,
          packSize: hasPackQty && productForm.packUnit ? `${productForm.packQuantity.trim()} ${productForm.packUnit}` : null,
          allowLoose: !isPiece && Boolean(productForm.allowLoose),
          loosePrice: !isPiece && productForm.allowLoose ? Number(productForm.loosePrice) : null,
          sellingPrice: Number(productForm.sellingPrice),
          gstRate: productForm.gstIncluded ? 0 : Number(productForm.gstRate || 0),
          lowStockLevel: Number(productForm.lowStockLevel || 0),
        }),
      });
      setProducts((prev) => [...prev, created]);
      setProductForm(EMPTY_PRODUCT);
      setMode(null);
      setNotice(`Added "${created.name}".`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddStock = async () => {
    if (!batchForm.quantity.trim() || Number(batchForm.quantity) <= 0) {
      setError('Valid quantity is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await apiFetch(
        `/api/v1/shops/${shopId}/products/${activeProduct.id}/stock`,
        {
          method: 'POST',
          body: JSON.stringify({
            batchNo: batchForm.batchNo.trim() || `BATCH-${Date.now()}`,
            quantity: Number(batchForm.quantity),
            costPrice: batchForm.costPrice ? Number(batchForm.costPrice) : null,
            expiryDate: batchForm.expiryDate.trim() || null,
          }),
        }
      );
      setBatchForm(EMPTY_BATCH);
      setMode(null);
      setNotice(`Stock added to "${activeProduct.name}".`);
      await loadProducts();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text style={styles.title}>Stock</Text>
          <Button
            title="Add product"
            size="sm"
            onPress={() => {
              setError('');
              setProductForm(EMPTY_PRODUCT);
              setMode('new-product');
            }}
          />
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search product, brand, pack..."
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
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 16 }}
          ListEmptyComponent={<EmptyState message="No products found." />}
          renderItem={({ item }) => {
            const stock = Number(item.totalStock || 0);
            const low = Number(item.lowStockLevel || 0);
            const tone =
              stock <= 0 ? 'danger' : low > 0 && stock <= low ? 'warn' : 'green';
            return (
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.rowTitle}>{item.categoryName || item.name}</Text>
                    <Badge label={`${formatQty(stock)} left`} tone={tone} />
                  </View>
                  <Text style={styles.rowMeta}>
                    {item.categoryName ? `${item.name} · ` : ''}{formatPack(item)} ·{' '}
                    <Text style={{ fontWeight: '700', color: colors.text }}>
                      {formatMoney(item.sellingPrice)}/{item.unit}
                    </Text>
                    {item.allowLoose && item.loosePrice != null ? (
                      <>
                        {' · Loose: '}
                        <Text style={{ fontWeight: '700', color: colors.text }}>
                          {formatMoney(item.loosePrice)}/{item.packUnit || 'unit'}
                        </Text>
                      </>
                    ) : null}
                    {Number(item.gstRate || 0) > 0 ? ` · GST ${item.gstRate}%` : ''}
                  </Text>
                </View>
                <Button
                  title="+ Stock"
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setError('');
                    setActiveProduct(item);
                    setBatchForm(EMPTY_BATCH);
                    setMode('add-stock');
                  }}
                />
              </View>
            );
          }}
        />
      )}

      <Modal visible={mode !== null} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView
            style={styles.modalCard}
            contentContainerStyle={{ paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.modalTitle}>
              {mode === 'new-product'
                ? 'Add product'
                : `Add stock · ${activeProduct?.name || ''}`}
            </Text>
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />

            {mode === 'new-product' ? (
              <>
                <Field
                  label="Product name"
                  required
                  value={productForm.name}
                  onChangeText={(v) => setProductForm({ ...productForm, name: v })}
                  placeholder="e.g. Urea 46%"
                />
                <Field
                  label="Brand"
                  optional
                  value={productForm.brand}
                  onChangeText={(v) => setProductForm({ ...productForm, brand: v })}
                  placeholder="e.g. IFFCO"
                />
                <Text style={styles.unitLabel}>Unit</Text>
                <View style={styles.unitGrid}>
                  {UNITS.map((u) => (
                    <TouchableOpacity
                      key={u}
                      style={[
                        styles.unitChip,
                        productForm.unit === u && styles.unitChipActive,
                      ]}
                      onPress={() => {
                        const allowed = PACK_UNITS_BY_UNIT[u] || [];
                        setProductForm({
                          ...productForm,
                          unit: u,
                          packUnit: allowed[0] || '',
                          packQuantity: allowed.length ? productForm.packQuantity : '',
                          allowLoose: allowed.length ? productForm.allowLoose : false,
                          loosePrice: allowed.length ? productForm.loosePrice : '',
                        });
                      }}
                    >
                      <Text
                        style={[
                          styles.unitChipText,
                          productForm.unit === u && styles.unitChipTextActive,
                        ]}
                      >
                        {u}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {(PACK_UNITS_BY_UNIT[productForm.unit] || []).length > 0 && (
                  <>
                    <Text style={styles.unitLabel}>
                      Pack size{productForm.allowLoose ? ' *' : ' (optional)'}
                    </Text>
                    <View style={styles.packRow}>
                      <TextInput
                        value={productForm.packQuantity}
                        onChangeText={(v) =>
                          setProductForm({ ...productForm, packQuantity: v })
                        }
                        keyboardType="decimal-pad"
                        placeholder={productForm.unit === 'BOTTLE' ? 'e.g. 1' : 'e.g. 45'}
                        placeholderTextColor="#7c8b80"
                        style={[styles.search, { flex: 1 }]}
                      />
                      <View style={styles.packUnitRow}>
                        {(PACK_UNITS_BY_UNIT[productForm.unit] || []).map((pu) => (
                          <TouchableOpacity
                            key={pu}
                            style={[
                              styles.unitChip,
                              productForm.packUnit === pu && styles.unitChipActive,
                            ]}
                            onPress={() =>
                              setProductForm({ ...productForm, packUnit: pu })
                            }
                          >
                            <Text
                              style={[
                                styles.unitChipText,
                                productForm.packUnit === pu && styles.unitChipTextActive,
                              ]}
                            >
                              {pu}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    </View>

                    <View style={styles.switchRow}>
                      <Text style={styles.unitLabel}>
                        Sell loose ({productForm.packUnit || 'unit'})
                      </Text>
                      <Switch
                        value={productForm.allowLoose}
                        onValueChange={(v) =>
                          setProductForm({ ...productForm, allowLoose: v })
                        }
                        trackColor={{ false: colors.borderStrong, true: colors.primary }}
                      />
                    </View>

                    {productForm.allowLoose && (
                      <Field
                        label={`Loose price per ${productForm.packUnit} (₹)`}
                        required
                        keyboardType="decimal-pad"
                        value={productForm.loosePrice}
                        onChangeText={(v) =>
                          setProductForm({ ...productForm, loosePrice: v })
                        }
                        placeholder="e.g. 7.00"
                      />
                    )}
                  </>
                )}

                <Field
                  label={`Selling price per ${productForm.unit} (₹)`}
                  required
                  keyboardType="decimal-pad"
                  value={productForm.sellingPrice}
                  onChangeText={(v) =>
                    setProductForm({ ...productForm, sellingPrice: v })
                  }
                  placeholder="e.g. 266"
                />
                <View style={styles.switchRow}>
                  <Text style={styles.unitLabel}>GST included in price</Text>
                  <Switch
                    value={productForm.gstIncluded}
                    onValueChange={(v) =>
                      setProductForm({ ...productForm, gstIncluded: v })
                    }
                    trackColor={{ false: colors.borderStrong, true: colors.primary }}
                  />
                </View>
                {!productForm.gstIncluded ? (
                  <Field
                    label="GST rate (%)"
                    keyboardType="decimal-pad"
                    value={productForm.gstRate}
                    onChangeText={(v) => setProductForm({ ...productForm, gstRate: v })}
                  />
                ) : null}
                <Field
                  label="Low stock alert level"
                  keyboardType="numeric"
                  value={productForm.lowStockLevel}
                  onChangeText={(v) =>
                    setProductForm({ ...productForm, lowStockLevel: v })
                  }
                />
              </>
            ) : (
              <>
                <Field
                  label="Quantity"
                  required
                  keyboardType="decimal-pad"
                  value={batchForm.quantity}
                  onChangeText={(v) => setBatchForm({ ...batchForm, quantity: v })}
                  placeholder="e.g. 50"
                />
                <Field
                  label="Batch no"
                  optional
                  value={batchForm.batchNo}
                  onChangeText={(v) => setBatchForm({ ...batchForm, batchNo: v })}
                  placeholder="Auto-generated if empty"
                />
                <Field
                  label="Cost price (₹)"
                  optional
                  keyboardType="decimal-pad"
                  value={batchForm.costPrice}
                  onChangeText={(v) => setBatchForm({ ...batchForm, costPrice: v })}
                />
                <Field
                  label="Expiry date (YYYY-MM-DD)"
                  optional
                  value={batchForm.expiryDate}
                  onChangeText={(v) => setBatchForm({ ...batchForm, expiryDate: v })}
                  placeholder="2027-06-30"
                />
              </>
            )}

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="secondary"
                disabled={saving}
                onPress={() => setMode(null)}
                style={{ flex: 1 }}
              />
              <Button
                title={mode === 'new-product' ? 'Save product' : 'Add stock'}
                loading={saving}
                onPress={mode === 'new-product' ? handleSaveProduct : handleAddStock}
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 16, paddingBottom: 10, gap: 10 },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  row: {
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 51, 31, 0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 20,
    maxHeight: '88%',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 14 },
  unitLabel: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  unitGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  unitChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  unitChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  unitChipText: { fontSize: 12, fontWeight: '600', color: colors.text },
  unitChipTextActive: { color: colors.primarySoftText },
  packRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  packUnitRow: { flexDirection: 'row', gap: 6 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
