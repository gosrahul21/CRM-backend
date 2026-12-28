import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { formatDateTime, formatMoney, formatQty } from '../lib/format';
import { AlertBanner, Badge, Button, EmptyState } from '../components/UI';
import { colors, radius } from '../theme';

export default function HomeScreen({ navigation }) {
  const { shop, shopId } = useShop();

  const [report, setReport] = useState({ count: 0, totalAmount: 0 });
  const [products, setProducts] = useState([]);
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      if (!shopId) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError('');
      try {
        const [rep, prods, saleList] = await Promise.all([
          apiFetch(`/api/v1/shops/${shopId}/reports/daily-sales`).catch(() => ({
            count: 0,
            totalAmount: 0,
          })),
          apiFetch(`/api/v1/shops/${shopId}/products`).catch(() => []),
          apiFetch(`/api/v1/shops/${shopId}/sales`).catch(() => []),
        ]);
        setReport(rep || { count: 0, totalAmount: 0 });
        setProducts(prods || []);
        setSales(saleList || []);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [shopId]
  );

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const lowStockProducts = products.filter((p) => {
    const stock = Number(p.totalStock || 0);
    const low = Number(p.lowStockLevel || 0);
    return stock <= 0 || (low > 0 && stock <= low);
  });

  const draftSales = sales.filter((s) => s.status === 'DRAFT');
  const recentSales = sales.filter((s) => s.status !== 'DRAFT').slice(0, 10);

  const handleConfirmDraft = async (sale) => {
    setBusyId(sale.id);
    setError('');
    setNotice('');
    try {
      const confirmed = await apiFetch(
        `/api/v1/shops/${shopId}/sales/${sale.id}/confirm?paymentMode=CASH`,
        { method: 'POST' }
      );
      setNotice(`Bill ${confirmed.billNo || `INV-${confirmed.id}`} confirmed.`);
      await loadAll(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelDraft = (sale) => {
    Alert.alert('Cancel bill?', `Cancel ${sale.billNo || `DRAFT-${sale.id}`}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel bill',
        style: 'destructive',
        onPress: async () => {
          setBusyId(sale.id);
          try {
            await apiFetch(`/api/v1/shops/${shopId}/sales/${sale.id}/cancel`, {
              method: 'POST',
            });
            setNotice(`Bill ${sale.billNo || `DRAFT-${sale.id}`} cancelled.`);
            await loadAll(true);
          } catch (err) {
            setError(err.message);
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} />
        }
      >
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Home</Text>
            <Text style={styles.subtitle}>{shop?.name} · Daily overview</Text>
          </View>
          <Button
            title="New bill"
            size="sm"
            onPress={() => navigation.navigate('NewBill')}
          />
        </View>

        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Sales today</Text>
            <Text style={styles.statValue}>
              {loading ? '—' : formatMoney(report.totalAmount)}
            </Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Bills today</Text>
            <Text style={styles.statValue}>{loading ? '—' : report.count ?? 0}</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Needs attention</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
        ) : lowStockProducts.length === 0 ? (
          <EmptyState message="All products are sufficiently stocked." />
        ) : (
          <View style={styles.panel}>
            {lowStockProducts.map((p, idx) => {
              const stock = Number(p.totalStock || 0);
              return (
                <View
                  key={p.id}
                  style={[styles.row, idx === lowStockProducts.length - 1 && styles.rowLast]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowTitleWrap}>
                      <Text style={styles.rowTitle}>{p.name}</Text>
                      <Badge
                        label={stock <= 0 ? 'Out of stock' : 'Low stock'}
                        tone={stock <= 0 ? 'danger' : 'warn'}
                      />
                    </View>
                    <Text style={styles.rowMeta}>
                      Available: {formatQty(stock)}
                      {Number(p.lowStockLevel) > 0
                        ? ` · Alert: ${formatQty(p.lowStockLevel)}`
                        : ''}
                    </Text>
                  </View>
                  <Button
                    title="Add stock"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      navigation.navigate('Stock', { addStockProductId: p.id })
                    }
                  />
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.sectionTitle}>Draft bills ({draftSales.length})</Text>
        {loading ? null : draftSales.length === 0 ? (
          <EmptyState message="No draft bills waiting." />
        ) : (
          <View style={styles.panel}>
            {draftSales.map((s, idx) => (
              <View
                key={s.id}
                style={[styles.row, idx === draftSales.length - 1 && styles.rowLast]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {s.billNo || `DRAFT-${s.id}`} · {formatMoney(s.grandTotal)}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {(s.items || []).length} item{(s.items || []).length === 1 ? '' : 's'}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button
                    title="Confirm"
                    size="sm"
                    loading={busyId === s.id}
                    onPress={() => handleConfirmDraft(s)}
                  />
                  <Button
                    title="Cancel"
                    size="sm"
                    variant="danger"
                    disabled={busyId === s.id}
                    onPress={() => handleCancelDraft(s)}
                  />
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent bills</Text>
          <TouchableOpacity onPress={() => navigation.navigate('SalesHistory')}>
            <Text style={styles.linkText}>View all</Text>
          </TouchableOpacity>
        </View>
        {loading ? null : recentSales.length === 0 ? (
          <EmptyState message="No completed bills yet." />
        ) : (
          <View style={styles.panel}>
            {recentSales.map((s, idx) => (
              <View
                key={s.id}
                style={[styles.row, idx === recentSales.length - 1 && styles.rowLast]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.rowTitleWrap}>
                    <Text style={styles.rowTitle}>{s.billNo || `INV-${s.id}`}</Text>
                    <Badge
                      label={s.status}
                      tone={s.status === 'CONFIRMED' ? 'green' : 'muted'}
                    />
                  </View>
                  <Text style={styles.rowMeta}>
                    {formatDateTime(s.confirmedAt)} · {(s.items || []).length} items
                  </Text>
                </View>
                <Text style={styles.amount}>{formatMoney(s.grandTotal)}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 28 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 13, color: colors.muted, marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 8 },
  statCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    padding: 14,
  },
  statLabel: { fontSize: 13, color: colors.muted },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.text, marginTop: 4 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: colors.muted,
    marginTop: 18,
    marginBottom: 8,
  },
  linkText: { fontSize: 13, fontWeight: '600', color: colors.primary, marginTop: 10 },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowLast: { borderBottomWidth: 0 },
  rowTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', color: colors.text },
});
