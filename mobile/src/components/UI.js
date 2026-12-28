import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors, radius } from '../theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  style,
}) {
  const isSmall = size === 'sm';
  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.surface
        : variant === 'ghost'
          ? 'transparent'
          : colors.surface;
  const borderColor =
    variant === 'secondary'
      ? colors.borderStrong
      : variant === 'danger'
        ? colors.dangerBorder
        : 'transparent';
  const textColor =
    variant === 'primary'
      ? colors.white
      : variant === 'danger'
        ? colors.danger
        : colors.text;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.75}
      style={[
        styles.btn,
        {
          backgroundColor: bg,
          borderColor,
          minHeight: isSmall ? 36 : 44,
          paddingHorizontal: isSmall ? 12 : 16,
          opacity: disabled || loading ? 0.55 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text style={[styles.btnText, { color: textColor, fontSize: isSmall ? 13 : 15 }]}>
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
}

export function Badge({ label, tone = 'muted' }) {
  const map = {
    green: { bg: colors.primarySoft, fg: colors.primarySoftText },
    warn: { bg: colors.warningBg, fg: colors.warning },
    danger: { bg: colors.dangerBg, fg: colors.danger },
    muted: { bg: colors.surfaceMuted, fg: colors.muted },
  };
  const { bg, fg } = map[tone] || map.muted;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function AlertBanner({ message, type = 'error', onDismiss }) {
  if (!message) return null;
  const map = {
    error: { bg: colors.dangerBg, border: colors.dangerBorder, fg: colors.danger },
    success: { bg: colors.primarySoft, border: '#bbf7d0', fg: colors.primarySoftText },
    warn: { bg: colors.warningBg, border: colors.warningBorder, fg: colors.warning },
  };
  const { bg, border, fg } = map[type] || map.error;
  return (
    <View style={[styles.alert, { backgroundColor: bg, borderColor: border }]}>
      <Text style={[styles.alertText, { color: fg }]}>{message}</Text>
      {onDismiss ? (
        <TouchableOpacity onPress={onDismiss} hitSlop={8}>
          <Text style={[styles.alertClose, { color: fg }]}>×</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Field({ label, required, optional, value, onChangeText, placeholder, ...props }) {
  return (
    <View style={styles.field}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={{ color: colors.danger }}> *</Text> : null}
          {optional ? <Text style={styles.opt}> (optional)</Text> : null}
        </Text>
      ) : null}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#7c8b80"
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export function EmptyState({ message, actionTitle, onAction }) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyText}>{message}</Text>
      {actionTitle && onAction ? (
        <Button title={actionTitle} onPress={onAction} style={{ marginTop: 12 }} />
      ) : null}
    </View>
  );
}

export const styles = StyleSheet.create({
  btn: {
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  btnText: {
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    marginBottom: 12,
    gap: 8,
  },
  alertText: {
    flex: 1,
    fontSize: 13,
  },
  alertClose: {
    fontSize: 18,
    fontWeight: '700',
    paddingHorizontal: 4,
  },
  field: {
    gap: 5,
    marginBottom: 12,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  opt: {
    fontSize: 12,
    fontWeight: '400',
    color: colors.muted,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 15,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    textAlign: 'center',
  },
});
