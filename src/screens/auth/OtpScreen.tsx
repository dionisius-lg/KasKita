import React, { useState, useEffect } from 'react';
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
import { Colors, Spacing, BorderRadius } from '../../theme';
import { Button, Input } from '../../components';
import { useAuthStore } from '../../store/useAuthStore';
import { useNavigation, useRoute } from '@react-navigation/native';
import { AuthNavigationProp, AuthRouteProp } from '../../navigation/types';

export const OtpScreen: React.FC = () => {
  const navigation = useNavigation<AuthNavigationProp<'Otp'>>();
  const route = useRoute<AuthRouteProp<'Otp'>>();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const [email, setEmail] = useState(route.params?.email || '');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const {
    requestOtp,
    resetPassword,
    completePasswordRecovery,
    cancelRecovery,
    isLoading,
    errorMessage,
    otpSent,
    recoveryVerified,
    recoveryEmail,
    clearError,
    resetOtpState,
  } = useAuthStore();

  useEffect(() => {
    return () => {
      resetOtpState();
      clearError();
    };
  }, [resetOtpState, clearError]);

  const handleRequestOtp = async () => {
    setLocalError(null);
    clearError();
    if (!email.trim()) {
      setLocalError('Email tidak boleh kosong.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setLocalError('Format email tidak valid.');
      return;
    }

    try {
      await requestOtp(email.trim());
      Alert.alert(
        'Email Terkirim',
        'Link pemulihan telah dikirim ke email Anda. Buka email di HP ini dan ketuk link tersebut untuk langsung mengatur password baru di KasKita.'
      );
    } catch (err: any) {
      Alert.alert(
        'Gagal Kirim Link Reset',
        err?.message || errorMessage || 'Gagal mengirim email reset password.'
      );
    }
  };

  const handleCompleteLinkRecovery = async () => {
    setLocalError(null);
    clearError();

    if (newPassword.length < 6) {
      setLocalError('Password baru minimal harus 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Konfirmasi password tidak cocok.');
      return;
    }

    try {
      await completePasswordRecovery(newPassword);
      Alert.alert(
        'Berhasil',
        'Password Anda telah berhasil diperbarui. Silakan masuk dengan password baru.',
        [{ text: 'OK', onPress: () => navigation.navigate('Login') }]
      );
    } catch (err: any) {
      Alert.alert(
        'Reset Gagal',
        err?.message || errorMessage || 'Gagal memperbarui password baru.'
      );
    }
  };

  const handleResetPassword = async () => {
    setLocalError(null);
    clearError();

    if (!token.trim()) {
      setLocalError('Kode OTP tidak boleh kosong.');
      return;
    }
    if (newPassword.length < 6) {
      setLocalError('Password baru minimal harus 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Konfirmasi password tidak cocok.');
      return;
    }

    try {
      await resetPassword(email.trim(), token.trim(), newPassword);
      Alert.alert(
        'Berhasil',
        'Password Anda telah berhasil direset. Silakan masuk dengan password baru.',
        [{ text: 'OK', onPress: () => navigation.navigate('Login') }]
      );
    } catch (err: any) {
      Alert.alert(
        'Reset Gagal',
        err?.message || errorMessage || 'Verifikasi OTP atau update password gagal.'
      );
    }
  };

  const handleBackToLogin = async () => {
    await cancelRecovery();
    navigation.navigate('Login');
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: themeColors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled">
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.brandTitle, { color: themeColors.primary }]}>
            KasKita
          </Text>
          <Text style={[styles.brandSubtitle, { color: themeColors.text }]}>
            Reset Password Akun
          </Text>
          <Text style={[styles.brandDescription, { color: themeColors.textSecondary }]}>
            {recoveryVerified
              ? 'Verifikasi link berhasil. Silakan tentukan password baru Anda.'
              : otpSent
              ? 'Buka link dari email Anda di HP ini, atau masukkan kode OTP jika tersedia.'
              : 'Masukkan email untuk menerima link pemulihan akun.'}
          </Text>
        </View>

        {/* Card */}
        <View
          style={[
            styles.formCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          {recoveryVerified ? (
            // Verified deep link mode: user is cryptographically verified via Supabase recovery token
            <>
              <View
                style={[
                  styles.infoBadge,
                  { backgroundColor: isDark ? '#064E3B' : '#ECFDF5' },
                ]}>
                <Text style={[styles.infoBadgeText, { color: themeColors.success }]}>
                  Terverifikasi untuk: {recoveryEmail || email || 'Akun Anda'}
                </Text>
              </View>

              <Input
                label="Password Baru"
                placeholder="Minimal 6 karakter"
                value={newPassword}
                onChangeText={setNewPassword}
                isPassword
              />

              <Input
                label="Konfirmasi Password Baru"
                placeholder="Masukkan ulang password baru"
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
                title="Simpan Password Baru"
                onPress={handleCompleteLinkRecovery}
                loading={isLoading}
                style={styles.submitButton}
              />
            </>
          ) : !otpSent ? (
            // Phase 1: Request reset email (deep link)
            <>
              <Input
                label="Email Terdaftar"
                placeholder="nama@keluarga.com"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              {localError || errorMessage ? (
                <View style={styles.errorContainer}>
                  <Text style={[styles.errorText, { color: themeColors.danger }]}>
                    {localError || errorMessage}
                  </Text>
                </View>
              ) : null}

              <Button
                title="Kirim Link Reset Password"
                onPress={handleRequestOtp}
                loading={isLoading}
                style={styles.submitButton}
              />
            </>
          ) : (
            // Phase 2: Waiting for deep link click (with optional OTP fallback)
            <>
              <View
                style={[
                  styles.infoBadge,
                  { backgroundColor: isDark ? '#1E293B' : '#EFF6FF' },
                ]}>
                <Text style={[styles.infoBadgeText, { color: themeColors.primary }]}>
                  Link reset dikirim ke: {email}
                </Text>
              </View>

              <Input
                label="Kode OTP (Opsional, jika email berisi kode)"
                placeholder="123456"
                value={token}
                onChangeText={setToken}
                keyboardType="number-pad"
                maxLength={8}
              />

              <Input
                label="Password Baru"
                placeholder="Minimal 6 karakter"
                value={newPassword}
                onChangeText={setNewPassword}
                isPassword
              />

              <Input
                label="Konfirmasi Password Baru"
                placeholder="Masukkan ulang password baru"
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
                title="Simpan Password Baru"
                onPress={handleResetPassword}
                loading={isLoading}
                style={styles.submitButton}
              />

              <TouchableOpacity
                onPress={handleRequestOtp}
                disabled={isLoading}
                style={styles.resendContainer}>
                <Text style={[styles.resendText, { color: themeColors.primary }]}>
                  Kirim Ulang Email Reset
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            onPress={handleBackToLogin}
            style={styles.backButton}>
            <Text style={[styles.backButtonText, { color: themeColors.textSecondary }]}>
              ← Kembali ke Halaman Login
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
    paddingHorizontal: Spacing.md,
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
  infoBadge: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.md,
    alignItems: 'center',
  },
  infoBadgeText: {
    fontSize: 13,
    fontWeight: '600',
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
    marginTop: Spacing.xs,
  },
  resendContainer: {
    marginTop: Spacing.md,
    alignItems: 'center',
  },
  resendText: {
    fontSize: 14,
    fontWeight: '600',
  },
  backButton: {
    marginTop: Spacing.lg,
    alignItems: 'center',
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: '500',
  },
});
