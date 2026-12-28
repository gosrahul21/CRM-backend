import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useShop } from '../context/ShopContext';
import { apiFetch } from '../lib/api';
import { AlertBanner, Badge, Button, EmptyState, Field } from '../components/UI';
import { colors, radius } from '../theme';

const EMPTY_STAFF = { name: '', phone: '', role: 'STAFF' };

export default function MoreScreen({ navigation }) {
  const { shop, shopId } = useShop();
  const { user, logout } = useAuth();

  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_STAFF);
  const [saving, setSaving] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/api/v1/shops/${shopId}/members`);
      setStaff(data || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  const handleInvite = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      setError('Staff name and phone are required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await apiFetch(`/api/v1/shops/${shopId}/members`, {
        method: 'POST',
        body: JSON.stringify({
          name: form.name.trim(),
          phone: form.phone.trim(),
          role: form.role,
        }),
      });
      setStaff((prev) => [...prev, created]);
      setForm(EMPTY_STAFF);
      setModalOpen(false);
      setNotice(`Invited "${created.name}" as ${created.role}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = (member) => {
    Alert.alert('Remove staff?', `Remove "${member.name}" from this shop?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiFetch(`/api/v1/shops/${shopId}/members/${member.id}`, {
              method: 'DELETE',
            });
            setStaff((prev) => prev.filter((m) => m.id !== member.id));
            setNotice(`Removed "${member.name}".`);
          } catch (err) {
            setError(err.message);
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.page} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>More</Text>
            <Text style={styles.subtitle}>{shop?.name} · Staff & account</Text>
          </View>
          <Button
            title="Invite staff"
            size="sm"
            onPress={() => {
              setError('');
              setModalOpen(true);
            }}
          />
        </View>

        <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
        <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />

        <Text style={styles.sectionTitle}>Staff members</Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 16 }} />
        ) : staff.length === 0 ? (
          <EmptyState message="No staff members added yet." />
        ) : (
          <View style={styles.panel}>
            {staff.map((m, idx) => (
              <View
                key={m.id}
                style={[styles.row, idx === staff.length - 1 && styles.rowLast]}
              >
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Text style={styles.rowTitle}>{m.name}</Text>
                    <Badge
                      label={m.role}
                      tone={m.role === 'OWNER' ? 'green' : 'muted'}
                    />
                  </View>
                  <Text style={styles.rowMeta}>{m.phone}</Text>
                </View>
                <Button
                  title="Remove"
                  size="sm"
                  variant="danger"
                  onPress={() => handleRemove(m)}
                />
              </View>
            ))}
          </View>
        )}

        <Text style={styles.sectionTitle}>Quick links</Text>
        <View style={styles.panel}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => navigation.navigate('SalesHistory')}
          >
            <Text style={styles.rowTitle}>Sales history</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.row, styles.rowLast]}
            onPress={() => navigation.getParent()?.navigate('Shops')}
          >
            <Text style={styles.rowTitle}>Switch shop</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.accountBox}>
          <Text style={styles.rowMeta}>Signed in as {user?.phoneNo || 'User'}</Text>
          <Button
            title="Log out"
            variant="danger"
            onPress={logout}
            style={{ marginTop: 10 }}
          />
        </View>
      </ScrollView>

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Invite staff member</Text>
            <Field
              label="Full name"
              required
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
            />
            <Field
              label="Phone"
              required
              keyboardType="phone-pad"
              value={form.phone}
              onChangeText={(v) => setForm({ ...form, phone: v })}
            />
            <Text style={styles.roleLabel}>Role</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
              {['STAFF', 'OWNER'].map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleChip, form.role === r && styles.roleChipActive]}
                  onPress={() => setForm({ ...form, role: r })}
                >
                  <Text
                    style={[
                      styles.roleChipText,
                      form.role === r && styles.roleChipTextActive,
                    ]}
                  >
                    {r}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button
                title="Cancel"
                variant="secondary"
                disabled={saving}
                onPress={() => setModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                title="Invite"
                loading={saving}
                onPress={handleInvite}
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
  content: { padding: 16, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 13, color: colors.muted, marginTop: 2 },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    color: colors.muted,
    marginTop: 18,
    marginBottom: 8,
  },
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
    justifyContent: 'space-between',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: 10,
  },
  rowLast: { borderBottomWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
  rowMeta: { fontSize: 12, color: colors.muted, marginTop: 2 },
  accountBox: { marginTop: 24, alignItems: 'center' },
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
  roleLabel: { fontSize: 13, fontWeight: '600', color: colors.text, marginBottom: 6 },
  roleChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  roleChipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  roleChipTextActive: { color: colors.primarySoftText },
});
