import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  useColorScheme,
} from 'react-native';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { Button } from '../../components';
import { useAuthStore } from '../../store/useAuthStore';

export const HomeScreen: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { user, logout, isLoading } = useAuthStore();

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: themeColors.background }]}>
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: themeColors.primary }]}>
            KasKita
          </Text>
          <Text style={[styles.subtitle, { color: themeColors.text }]}>
            Aplikasi Keuangan Keluarga
          </Text>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>
            Status Sesi Autentikasi
          </Text>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: themeColors.textSecondary }]}>
              Email:
            </Text>
            <Text style={[styles.infoValue, { color: themeColors.text }]}>
              {user?.email || 'N/A'}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: themeColors.textSecondary }]}>
              Role:
            </Text>
            <View
              style={[
                styles.roleBadge,
                {
                  backgroundColor:
                    user?.role_type === 'admin'
                      ? themeColors.primary
                      : isDark
                      ? '#374151'
                      : '#E5E7EB',
                },
              ]}>
              <Text
                style={[
                  styles.roleText,
                  {
                    color:
                      user?.role_type === 'admin'
                        ? '#FFFFFF'
                        : themeColors.text,
                  },
                ]}>
                {user?.role_type === 'admin' ? 'Super Admin' : 'Family Member'}
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <Text style={[styles.infoLabel, { color: themeColors.textSecondary }]}>
              User ID:
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.infoValue,
                { color: themeColors.textSecondary, fontSize: 12 },
              ]}>
              {user?.id || 'N/A'}
            </Text>
          </View>

          <Button
            title="Keluar (Logout)"
            onPress={logout}
            variant="danger"
            loading={isLoading}
            style={styles.logoutButton}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: Spacing.lg,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: Spacing.xs,
  },
  card: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: Spacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  infoLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    maxWidth: '65%',
  },
  roleBadge: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  roleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  logoutButton: {
    marginTop: Spacing.xl,
  },
});
