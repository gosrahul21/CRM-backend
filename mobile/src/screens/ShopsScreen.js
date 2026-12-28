import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { SHOP_TYPE_LABELS } from '../lib/format';
import { AlertBanner, Button, EmptyState, Field } from '../components/UI';
import { colors, radius } from '../theme';

const EMPTY_SHOP = { name: '', address: '', gstin: '', shopType: 'FERTILIZER' };

export default function ShopsScreen({ navigation }) {
  const { user, logout } = useAuth();
  const { setShop } = useShop();

  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_SHOP);
  const [saving, setSaving] = useState(false);

  const loadShops = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const data = await apiFetch('/api/v1/shops/mine');
      setShops(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  const handleSelectShop = (s) => {
    setShop(s);
    navigation.navigate('ShopTabs');
  };

  const handleCreate = async () => {
    if (!form.name.trim()) {
      setError('Shop name is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await apiFetch('/api/v1/shops', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          address: form.address.trim(),
          gstin: form.gstin.trim(),
          shopType: form.shopType,
        }),
      });
      setShops((prev) => [...prev, created]);
      setForm(EMPTY_SHOP);
      setModalOpen(false);
      setNotice(`Shop "${created.name}" created.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.page}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadShops(true)} />
        }
      >
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandBadge}>
              <Ionicons name="storefront-outline" size={20} color={colors.white} />
            </View>
            <View>
              <Text style={styles.title}>Select a shop</Text>
              <Text style={styles.subtitle}>{user?.phoneNo || 'Signed in'}</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <Button title="New shop" size="sm" onPress={() => setModalOpen(true)} />
            <Button title="Log out" size="sm" variant="secondary" onPress={logout} />
          </View>
        </View>

        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />

        {loading ? (
          <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
        ) : shops.length === 0 ? (
          <EmptyState
            message="No shops yet."
            actionTitle="Create your first shop"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <View style={styles.list}>
            {shops.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={styles.tile}
                activeOpacity={0.75}
                onPress={() => handleSelectShop(s)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.tileTitle}>{s.name}</Text>
                  <Text style={styles.tileMeta}>
                    {[s.address, SHOP_TYPE_LABELS[s.shopType] || s.shopType]
                      .filter(Boolean)
                      .join(' · ') || 'No address added'}
                  </Text>
                </View>
                <Ionicons name="arrow-forward" size={18} color={colors.muted} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Create new shop</Text>
            <Field
              label="Shop name"
              required
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              placeholder="e.g. Kisan Agro Center"
            />
            <Field
              label="Address"
              optional
              value={form.address}
              onChangeText={(v) => setForm({ ...form, address: v })}
              placeholder="City / Market road"
            />
            <Field
              label="GSTIN"
              optional
              value={form.gstin}
              onChangeText={(v) => setForm({ ...form, gstin: v })}
              placeholder="15-character GSTIN"
            />
            <Text style={styles.typeLabel}>Shop type</Text>
            <View style={styles.typeGrid}>
              {Object.entries(SHOP_TYPE_LABELS).map(([val, label]) => (
                <TouchableOpacity
                  key={val}
                  style={[styles.typeChip, form.shopType === val && styles.typeChipActive]}
                  onPress={() => setForm({ ...form, shopType: val })}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      form.shopType === val && styles.typeChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="secondary"
                disabled={saving}
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Create shop"
                loading={saving}
                onPress={handleCreate}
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
  content: { padding: 16 },
  header: { marginBottom: 16, gap: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandBadge: {
    width: 40,
    height: 40,
    borderRadius: radius.panel,
    backgroundColor: colors.sidebar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 13, color: colors.muted },
  headerActions: { flexDirection: 'row', gap: 8 },
  list: { gap: 10 },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
  },
  tileTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
  tileMeta: { fontSize: 13, color: colors.muted, marginTop: 2 },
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
  typeLabel: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 16 },
  typeChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  typeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  typeChipText: { fontSize: 12, fontWeight: '600', color: colors.text },
  typeChipTextActive: { color: colors.primarySoftText },
  modalActions: { flexDirection: 'row', gap: 10 },
});
