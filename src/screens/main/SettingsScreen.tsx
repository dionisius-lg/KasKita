import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../../store/useAlertStore';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { PressableScale } from '../../components/PressableScale';
import { useAuthStore } from '../../store/useAuthStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { useSyncStore } from '../../store/useSyncStore';
import { cleanupOldReceiptPhotos } from '../../services/photoService';
import { formatRupiah } from '../../utils';
import {
  CategoryManagementModal,
  WalletManagementModal,
  UserManagementModal,
  CutoffDatePickerModal,
  TargetBudgetModal,
  ReminderManagementModal,
} from '../../components';

export const SettingsScreen: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { user, logout, isLoading } = useAuthStore();
  const isAdmin = user?.role_type === 'admin';

  // Modal Visibility States
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const [userModalVisible, setUserModalVisible] = useState(false);
  const [cutoffModalVisible, setCutoffModalVisible] = useState(false);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [reminderModalVisible, setReminderModalVisible] = useState(false);

  // Global Settings Store
  const { cutoffDay, targetBudget, autoCleanupPhotos, setAutoCleanupPhotos } =
    useSettingsStore();
  const { syncState, performSync, isSyncing, lastSyncedAt } = useSyncStore();

  const handleLogout = () => {
    Alert.alert('Konfirmasi Keluar', 'Apakah Anda yakin ingin keluar dari akun ini?', [
      { text: 'Batal', style: 'cancel' },
      { text: 'Keluar', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const handleAutoCleanupToggle = (value: boolean) => {
    setAutoCleanupPhotos(value);
    if (value) {
      Alert.alert(
        'Auto-Cleanup Aktif',
        'Foto struk yang berumur lebih dari 3 bulan akan dihapus otomatis dari penyimpanan HP dan cloud Supabase untuk menghemat kuota 1GB.'
      );
    }
  };

  const handleManualCleanup = () => {
    Alert.alert(
      'Konfirmasi Pembersihan Struk',
      'Hapus seluruh foto struk yang berumur lebih dari 3 bulan (90 hari)? Catatan teks transaksi Anda akan tetap aman dan utuh.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Bersihkan Sekarang',
          style: 'destructive',
          onPress: async () => {
            const res = await cleanupOldReceiptPhotos(90);
            Alert.alert(
              'Pembersihan Selesai',
              `Sebanyak ${res.cleanedCount} foto struk kadaluarsa berhasil dibersihkan dari penyimpanan HP & cloud Supabase.`
            );
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <AppHeader
        title="Pengaturan"
        subtitle="KasKita Keluarga"
        syncState={syncState}
        onSyncPress={() => performSync()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* USER PROFILE CARD */}
        <View
          style={[
            styles.profileCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarEmoji}>{isAdmin ? '👑' : '👤'}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.profileEmail, { color: themeColors.text }]}>
              {user?.email || 'user@kaskita.local'}
            </Text>
            <View
              style={[
                styles.roleBadge,
                {
                  backgroundColor: isAdmin
                    ? themeColors.primary
                    : isDark
                    ? '#374151'
                    : '#E5E7EB',
                },
              ]}>
              <Text
                style={[
                  styles.roleText,
                  { color: isAdmin ? '#FFFFFF' : themeColors.text },
                ]}>
                {isAdmin ? 'Super Admin' : 'Anggota Keluarga'}
              </Text>
            </View>
          </View>
        </View>

        {/* Admin-only section (RBAC) */}
        {isAdmin ? (
          <View style={styles.sectionContainer}>
            <Text style={[styles.sectionTitle, { color: themeColors.primary }]}>
              MENU KHUSUS SUPER ADMIN
            </Text>

            <View
              style={[
                styles.menuCard,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => setUserModalVisible(true)}>
                <Text style={styles.menuItemEmoji}>👥</Text>
                <View style={styles.menuItemTextContainer}>
                  <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                    Manajemen Pengguna & Izin (RBAC)
                  </Text>
                  <Text
                    style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                    Kelola akun istri/anak & izin hak akses
                  </Text>
                </View>
                <Text style={{ color: themeColors.textSecondary }}>›</Text>
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => setWalletModalVisible(true)}>
                <Text style={styles.menuItemEmoji}>💳</Text>
                <View style={styles.menuItemTextContainer}>
                  <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                    Master Data Dompet & Rekening
                  </Text>
                  <Text
                    style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                    Kelola rekening bersama & dompet tunai
                  </Text>
                </View>
                <Text style={{ color: themeColors.textSecondary }}>›</Text>
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => setCategoryModalVisible(true)}>
                <Text style={styles.menuItemEmoji}>🏷️</Text>
                <View style={styles.menuItemTextContainer}>
                  <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                    Master Data Kategori Transaksi
                  </Text>
                  <Text
                    style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                    Visual grouping & tipe kategori
                  </Text>
                </View>
                <Text style={{ color: themeColors.textSecondary }}>›</Text>
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => setCutoffModalVisible(true)}>
                <Text style={styles.menuItemEmoji}>📅</Text>
                <View style={styles.menuItemTextContainer}>
                  <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                    Tanggal Cut-off Siklus Bulanan
                  </Text>
                  <Text
                    style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                    Siklus dimulai tgl {cutoffDay} tiap bulan
                  </Text>
                </View>
                <Text style={{ color: themeColors.textSecondary }}>›</Text>
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => setBudgetModalVisible(true)}>
                <Text style={styles.menuItemEmoji}>🎯</Text>
                <View style={styles.menuItemTextContainer}>
                  <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                    Target Anggaran Bulanan
                  </Text>
                  <Text
                    style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                    Plafon saat ini: {formatRupiah(targetBudget)}
                  </Text>
                </View>
                <Text style={{ color: themeColors.textSecondary }}>›</Text>
              </TouchableOpacity>

              <View style={styles.divider} />

              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => setReminderModalVisible(true)}>
                <Text style={styles.menuItemEmoji}>🔔</Text>
                <View style={styles.menuItemTextContainer}>
                  <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                    Master Data Pengingat Tagihan
                  </Text>
                  <Text
                    style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                    Kelola tagihan rutin bulanan (Listrik, WiFi, dll.)
                  </Text>
                </View>
                <Text style={{ color: themeColors.textSecondary }}>›</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* GENERAL SETTINGS */}
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: themeColors.textSecondary }]}>
            PENGATURAN UMUM
          </Text>

          <View
            style={[
              styles.menuCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}>
            {/* Auto-Cleanup Toggle */}
            <View style={styles.menuItem}>
              <Text style={styles.menuItemEmoji}>🧹</Text>
              <View style={styles.menuItemTextContainer}>
                <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                  Hapus Foto Struk &gt; 3 Bulan
                </Text>
                <Text
                  style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                  Hemat memori HP & kuota 1GB Supabase
                </Text>
              </View>
              <Switch
                value={autoCleanupPhotos}
                onValueChange={handleAutoCleanupToggle}
                trackColor={{ false: '#9CA3AF', true: themeColors.primary }}
              />
            </View>

            {/* Quick Clean Now Trigger */}
            <TouchableOpacity
              style={[styles.menuItem, { paddingLeft: 44 }]}
              activeOpacity={0.7}
              onPress={handleManualCleanup}>
              <View style={styles.menuItemTextContainer}>
                <Text style={[styles.menuItemDesc, { color: themeColors.primary, fontWeight: '600' }]}>
                  Bersihkan Foto Kadaluarsa Sekarang
                </Text>
              </View>
              <Text style={{ color: themeColors.primary }}>›</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            {/* Offline-First Information */}
            <View style={styles.menuItem}>
              <Text style={styles.menuItemEmoji}>📶</Text>
              <View style={styles.menuItemTextContainer}>
                <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                  Mode Offline-First
                </Text>
                <Text
                  style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                  WatermelonDB Lokal Aktif (Bisa input tanpa sinyal)
                </Text>
              </View>
              <Text style={{ color: themeColors.success, fontWeight: '700' }}>
                ON
              </Text>
            </View>

            <View style={styles.divider} />

            {/* Cloud Sync Manual Trigger */}
            <TouchableOpacity
              style={styles.menuItem}
              activeOpacity={0.7}
              onPress={async () => {
                const res = await performSync();
                if (res.success) {
                  Alert.alert('Sinkronisasi Sukses', 'Semua data telah sinkron dengan server Supabase.');
                } else {
                  Alert.alert('Gagal Sinkron', res.error || 'Periksa koneksi internet Anda.');
                }
              }}>
              <Text style={styles.menuItemEmoji}>☁️</Text>
              <View style={styles.menuItemTextContainer}>
                <Text style={[styles.menuItemTitle, { color: themeColors.text }]}>
                  Sinkronisasi Cloud Supabase
                </Text>
                <Text
                  style={[styles.menuItemDesc, { color: themeColors.textSecondary }]}>
                  {lastSyncedAt
                    ? `Terakhir: ${lastSyncedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Ketuk untuk sinkronkan manual'}
                </Text>
              </View>
              <Text
                style={{
                  color: syncState === 'synced' ? themeColors.success : themeColors.warning,
                  fontWeight: '700',
                  fontSize: 13,
                }}>
                {isSyncing ? 'SYNCING...' : syncState === 'synced' ? 'SYNCED' : 'OFFLINE'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* LOGOUT BUTTON */}
        <TouchableOpacity
          onPress={handleLogout}
          disabled={isLoading}
          activeOpacity={0.8}
          style={[
            styles.logoutButton,
            { borderColor: themeColors.danger, backgroundColor: themeColors.surface },
          ]}>
          <Text style={[styles.logoutText, { color: themeColors.danger }]}>
            Keluar dari Aplikasi (Logout)
          </Text>
        </TouchableOpacity>

        <Text
          style={[
            styles.versionText,
            { color: themeColors.textSecondary },
          ]}>
          KasKita v1.0.0 • Offline-First Family Finance
        </Text>
      </ScrollView>

      {/* INTERACTIVE MANAGEMENT MODALS */}
      <CategoryManagementModal
        visible={categoryModalVisible}
        onClose={() => setCategoryModalVisible(false)}
      />
      <WalletManagementModal
        visible={walletModalVisible}
        onClose={() => setWalletModalVisible(false)}
      />
      <UserManagementModal
        visible={userModalVisible}
        onClose={() => setUserModalVisible(false)}
      />
      <CutoffDatePickerModal
        visible={cutoffModalVisible}
        onClose={() => setCutoffModalVisible(false)}
      />
      <TargetBudgetModal
        visible={budgetModalVisible}
        onClose={() => setBudgetModalVisible(false)}
      />
      <ReminderManagementModal
        visible={reminderModalVisible}
        onClose={() => setReminderModalVisible(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: 110,
  },
  profileCard: {
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  avatarEmoji: {
    fontSize: 24,
  },
  profileInfo: {
    flex: 1,
  },
  profileEmail: {
    fontSize: 16,
    fontWeight: '700',
  },
  roleBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.sm,
    marginTop: 4,
  },
  roleText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sectionContainer: {
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: Spacing.xs,
    paddingHorizontal: Spacing.xs,
  },
  menuCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
  },
  menuItemEmoji: {
    fontSize: 20,
    marginRight: Spacing.md,
  },
  menuItemTextContainer: {
    flex: 1,
  },
  menuItemTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  menuItemDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
    marginHorizontal: Spacing.md,
  },
  logoutButton: {
    borderWidth: 1.5,
    borderRadius: BorderRadius.sm,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
  },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: Spacing.md,
  },
});
