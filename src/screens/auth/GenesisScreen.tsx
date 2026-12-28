import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../../store/useAlertStore';
import { useNavigation } from '@react-navigation/native';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { Button, Input } from '../../components';
import { useAuthStore } from '../../store/useAuthStore';
import { AuthNavigationProp } from '../../navigation/types';

export const GenesisScreen: React.FC = () => {
  const navigation = useNavigation<AuthNavigationProp<'Genesis'>>();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const { registerGenesis, isLoading, errorMessage, clearError } = useAuthStore();

  const validate = (): boolean => {
    setLocalError(null);
    clearError();

    if (!email.trim()) {
      setLocalError('Email tidak boleh kosong.');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setLocalError('Format email tidak valid.');
      return false;
    }
    if (password.length < 6) {
      setLocalError('Password minimal harus 6 karakter.');
      return false;
    }
    if (password !== confirmPassword) {
      setLocalError('Konfirmasi password tidak cocok.');
      return false;
    }
    return true;
  };

  const handleRegister = async () => {
    if (!validate()) return;
    try {
      await registerGenesis(email.trim(), password);
    } catch (err: any) {
      Alert.alert(
        'Pendaftaran Gagal',
        err?.message || errorMessage || 'Terjadi kesalahan saat pendaftaran akun Genesis.'
      );
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: themeColors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        {/* Header Branding */}
        <View style={styles.header}>
          <Text style={[styles.brandTitle, { color: themeColors.primary }]}>
            KasKita
          </Text>
          <Text style={[styles.brandSubtitle, { color: themeColors.text }]}>
            Inisialisasi Kas Keluarga
          </Text>
          <Text style={[styles.brandDescription, { color: themeColors.textSecondary }]}>
            Aplikasi Keuangan Keluarga Offline-First
          </Text>
        </View>

        {/* Genesis Notice Card */}
        <View
          style={[
            styles.noticeCard,
            {
              backgroundColor: isDark ? '#1E293B' : '#EEF2FF',
              borderColor: themeColors.primary,
            },
          ]}>
          <Text style={[styles.noticeBadge, { color: themeColors.primary }]}>
            MODE GENESIS (AKUN PERTAMA)
          </Text>
          <Text style={[styles.noticeText, { color: themeColors.text }]}>
            Akun pertama yang didaftarkan akan menjadi{' '}
            <Text style={{ fontWeight: '700' }}>Super Admin</Text> (Kepala Keuangan).
            Setelah pendaftaran berhasil, registrasi baru akan dikunci selamanya.
          </Text>
        </View>

        {/* Registration Form */}
        <View
          style={[
            styles.formCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          <Input
            label="Email Super Admin"
            placeholder="nama@keluarga.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Input
            label="Password"
            placeholder="Minimal 6 karakter"
            value={password}
            onChangeText={setPassword}
            isPassword
          />

          <Input
            label="Konfirmasi Password"
            placeholder="Masukkan ulang password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            isPassword
          />

          {localError || errorMessage ? (
            <View style={styles.errorContainer}>
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {localError || errorMessage}
              </Text>
            </View>
          ) : null}

          <Button
            title="Daftar Super Admin"
            onPress={handleRegister}
            loading={isLoading}
            style={styles.submitButton}
          />

          <TouchableOpacity
            onPress={() => navigation.navigate('Login')}
            style={styles.switchAuthButton}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={[styles.switchAuthText, { color: themeColors.textSecondary }]}>
              Sudah punya akun keluarga?{' '}
              <Text style={{ color: themeColors.primary, fontWeight: '700' }}>
                Masuk
              </Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  brandTitle: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: Spacing.xs,
  },
  brandDescription: {
    fontSize: 14,
    marginTop: Spacing.xs,
    textAlign: 'center',
  },
  noticeCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  noticeBadge: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: Spacing.xs,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 18,
  },
  formCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  errorContainer: {
    marginBottom: Spacing.md,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    backgroundColor: '#FEE2E2',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  submitButton: {
    marginTop: Spacing.sm,
  },
  switchAuthButton: {
    marginTop: Spacing.md,
    alignItems: 'center',
  },
  switchAuthText: {
    fontSize: 13,
  },
});
