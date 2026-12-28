import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { AlertBanner, Button, Field } from '../components/UI';
import { colors, radius } from '../theme';

export default function LoginScreen() {
  const { login } = useAuth();
  const [phone, setPhone] = useState('+919876543210');
  const [otp, setOtp] = useState('123456');
  const [otpSent, setOtpSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleSendOtp = async () => {
    if (!phone.trim()) {
      setError('Phone number is required.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setOtpSent(true);
      setNotice('OTP sent. Use 123456 in dev mode.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp.trim()) {
      setError('Please enter the 6-digit OTP.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const data = await apiFetch('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim(), otp: otp.trim() }),
      });
      await login(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.page}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.center} keyboardShouldPersistTaps="handled">
        <View style={styles.panel}>
          <View style={styles.brandBadge}>
            <Ionicons name="storefront-outline" size={24} color={colors.white} />
          </View>
          <Text style={styles.title}>Jharkhand Fertilizers CRM</Text>
          <Text style={styles.subtitle}>Sign in with your phone number (Dev OTP: 123456)</Text>

          <AlertBanner type="error" message={error} onDismiss={() => setError('')} />
          <AlertBanner type="success" message={notice} onDismiss={() => setNotice('')} />

          <Field
            label="Phone number"
            required
            value={phone}
            onChangeText={setPhone}
            placeholder="+91 98765 43210"
            keyboardType="phone-pad"
            autoComplete="tel"
            editable={!busy}
          />

          {otpSent ? (
            <Field
              label="OTP"
              required
              value={otp}
              onChangeText={setOtp}
              placeholder="Enter 6-digit OTP"
              keyboardType="number-pad"
              editable={!busy}
            />
          ) : null}

          <Button
            title={otpSent ? 'Verify & Log in' : 'Send OTP'}
            onPress={otpSent ? handleVerifyOtp : handleSendOtp}
            loading={busy}
            style={{ marginTop: 4 }}
          />

          {otpSent ? (
            <Button
              title="Change phone number"
              variant="ghost"
              disabled={busy}
              onPress={() => {
                setOtpSent(false);
                setNotice('');
                setError('');
              }}
              style={{ marginTop: 6 }}
            />
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  center: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  panel: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.panel,
    padding: 24,
  },
  brandBadge: {
    width: 44,
    height: 44,
    borderRadius: radius.panel,
    backgroundColor: colors.sidebar,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 4,
    marginBottom: 18,
  },
});
