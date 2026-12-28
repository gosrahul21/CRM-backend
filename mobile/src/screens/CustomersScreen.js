import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { maskAadhaar } from '../lib/format';
import { AlertBanner, Button, EmptyState, Field } from '../components/UI';
import { colors, radius } from '../theme';

const EMPTY_FORM = { name: '', phone: '', village: '', aadhaarNo: '' };

export default function CustomersScreen({ navigation }) {
  const { shopId } = useShop();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/api/v1/shops/${shopId}/customers`);
      setCustomers(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      [c.name, c.phone, c.village, c.aadhaarNo].some((v) =>
        String(v || '').toLowerCase().includes(q)
      )
    );
  }, [customers, search]);

  const handleSave = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Customer name and phone are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          village: form.village.trim() || null,
          aadhaarNo: form.aadhaarNo.trim() || null,
        }),
      });
      setCustomers((prev) => [...prev, created]);
      setForm(EMPTY_FORM);
      setModalOpen(false);
      setNotice(`Added customer "${created.name}".`);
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
          <Text style={styles.title}>Customers</Text>
          <Button
            title="Add customer"
            size="sm"
            onPress={() => {
              setError('');
              setModalOpen(true);
            }}
          />
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, phone, or village..."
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
          ListEmptyComponent={
            <EmptyState
              message={search ? 'No customers match your search.' : 'No customers yet.'}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowMeta}>
                  {item.phone}
                  {item.village ? ` · ${item.village}` : ''}
                  {item.aadhaarNo ? ` · ${maskAadhaar(item.aadhaarNo)}` : ''}
                </Text>
              </View>
              <Button
                title="Bill"
                size="sm"
                variant="secondary"
                onPress={() => navigation.navigate('NewBill', { customer: item })}
              />
            </View>
          )}
        />
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add customer</Text>
            <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
            <Field
              label="Full name"
              required
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              placeholder="e.g. Ramesh Kumar"
            />
            <Field
              label="Phone"
              required
              keyboardType="phone-pad"
              value={form.phone}
              onChangeText={(v) => setForm({ ...form, phone: v })}
              placeholder="+91 98765 43210"
            />
            <Field
              label="Village"
              optional
              value={form.village}
              onChangeText={(v) => setForm({ ...form, village: v })}
              placeholder="Village / Area"
            />
            <Field
              label="Aadhaar number"
              optional
              keyboardType="number-pad"
              value={form.aadhaarNo}
              onChangeText={(v) => setForm({ ...form, aadhaarNo: v })}
              placeholder="12-digit Aadhaar"
            />
            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="secondary"
                disabled={saving}
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Save"
                loading={saving}
                onPress={handleSave}
                style={{ flex: 1 }}
              />
            </View>
          </View>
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
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 14 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
