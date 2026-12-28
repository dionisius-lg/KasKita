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
import { Colors, Spacing, BorderRadius } from '../../theme';
import { Button, Input } from '../../components';
import { useAuthStore } from '../../store/useAuthStore';
import { useNavigation } from '@react-navigation/native';
import { AuthNavigationProp } from '../../navigation/types';

export const LoginScreen: React.FC = () => {
  const navigation = useNavigation<AuthNavigationProp<'Login'>>();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const { login, isLoading, errorMessage, clearError } = useAuthStore();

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
    if (!password) {
      setLocalError('Password tidak boleh kosong.');
      return false;
    }
    return true;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    try {
      await login(email.trim(), password);
    } catch (err: any) {
      Alert.alert(
        'Login Gagal',
        err?.message || errorMessage || 'Periksa kembali email dan password Anda.'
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
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.brandTitle, { color: themeColors.primary }]}>
            KasKita
          </Text>
          <Text style={[styles.brandSubtitle, { color: themeColors.text }]}>
            Masuk ke Akun Keluarga
          </Text>
          <Text style={[styles.brandDescription, { color: themeColors.textSecondary }]}>
            Pencatatan Keuangan Keluarga Tanpa Batas Jaringan
          </Text>
        </View>

        {/* Form Card */}
        <View
          style={[
            styles.formCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          <Input
            label="Email"
            placeholder="nama@keluarga.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Input
            label="Password"
            placeholder="Masukkan password"
            value={password}
            onChangeText={setPassword}
            isPassword
          />

          <View style={styles.forgotPasswordContainer}>
            <TouchableOpacity
              onPress={() => navigation.navigate('Otp', { email: email.trim() })}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text
                style={[
                  styles.forgotPasswordText,
                  { color: themeColors.primary },
                ]}>
                Lupa Password?
              </Text>
            </TouchableOpacity>
          </View>

          {localError || errorMessage ? (
            <View style={styles.errorContainer}>
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {localError || errorMessage}
              </Text>
            </View>
          ) : null}

          <Button
            title="Masuk"
            onPress={handleLogin}
            loading={isLoading}
            style={styles.submitButton}
          />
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
  forgotPasswordContainer: {
    alignItems: 'flex-end',
    marginBottom: Spacing.md,
    marginTop: -Spacing.xs,
  },
  forgotPasswordText: {
    fontSize: 14,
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
});
