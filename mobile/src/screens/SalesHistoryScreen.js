import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { formatDateTime, formatMoney } from '../lib/format';
import { AlertBanner, Badge, EmptyState } from '../components/UI';
import { colors, radius } from '../theme';

const STATUS_FILTERS = ['ALL', 'CONFIRMED', 'DRAFT', 'CANCELLED'];

export default function SalesHistoryScreen() {
  const { shopId } = useShop();
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadSales = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/api/v1/shops/${shopId}/sales`);
      setSales(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (!q) return true;
      return [s.billNo, `DRAFT-${s.id}`, `INV-${s.id}`, s.status].some((v) =>
        String(v || '').toLowerCase().includes(q)
      );
    });
  }, [sales, statusFilter, search]);

  return (
    <SafeAreaView style={styles.page} edges={['bottom']}>
      <View style={styles.header}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search bill no..."
          placeholderTextColor="#7c8b80"
          style={styles.search}
        />
        <View style={styles.chips}>
          {STATUS_FILTERS.map((st) => (
            <TouchableOpacity
              key={st}
              style={[styles.chip, statusFilter === st && styles.chipActive]}
              onPress={() => setStatusFilter(st)}
            >
              <Text
                style={[styles.chipText, statusFilter === st && styles.chipTextActive]}
              >
                {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={{ paddingHorizontal: 16 }}>
        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{ padding: 16 }}
          ListEmptyComponent={<EmptyState message="No bills match your filter." />}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={styles.rowTitle}>
                    {item.billNo || `${item.status}-${item.id}`}
                  </Text>
                  <Badge
                    label={item.status}
                    tone={
                      item.status === 'CONFIRMED'
                        ? 'green'
                        : item.status === 'CANCELLED'
                          ? 'danger'
                          : 'warn'
                    }
                  />
                </View>
                <Text style={styles.rowMeta}>
                  {formatDateTime(item.confirmedAt || item.createdAt)} ·{' '}
                  {(item.items || []).length} items
                </Text>
              </View>
              <Text style={styles.amount}>{formatMoney(item.grandTotal)}</Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 16, paddingBottom: 8, gap: 10 },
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
  chips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  chipTextActive: { color: colors.white },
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '700', color: colors.text },
});
