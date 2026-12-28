import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Switch,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../store/useAlertStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius } from '../theme';
import {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
} from '../database/services/userService';
import { User, UserPermissions } from '../database/models';

interface UserManagementModalProps {
  visible: boolean;
  onClose: () => void;
}

export const UserManagementModal: React.FC<UserManagementModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const [users, setUsers] = useState<User[]>([]);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);

  // Form states
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<'admin' | 'user'>('user');
  const [canInputExpense, setCanInputExpense] = useState(true);
  const [canInputIncome, setCanInputIncome] = useState(false);
  const [canViewReports, setCanViewReports] = useState(true);
  const [canManageCategories, setCanManageCategories] = useState(false);
  const [canManageWallets, setCanManageWallets] = useState(false);

  const loadData = async () => {
    try {
      const data = await getUsers();
      setUsers(data);
    } catch {
      Alert.alert('Gagal', 'Tidak dapat memuat data anggota keluarga.');
    }
  };

  useEffect(() => {
    if (visible) {
      loadData();
      setIsFormVisible(false);
      setEditingUser(null);
    }
  }, [visible]);

  const handleOpenAdd = () => {
    setEditingUser(null);
    setFormEmail('');
    setFormRole('user');
    setCanInputExpense(true);
    setCanInputIncome(false);
    setCanViewReports(true);
    setCanManageCategories(false);
    setCanManageWallets(false);
    setIsFormVisible(true);
  };

  const handleOpenEdit = (u: User) => {
    setEditingUser(u);
    setFormEmail(u.email);
    setFormRole(u.roleType);
    const p = u.parsedPermissions;
    setCanInputExpense(p.can_input_expense);
    setCanInputIncome(p.can_input_income);
    setCanViewReports(p.can_view_reports);
    setCanManageCategories(p.can_manage_categories);
    setCanManageWallets(p.can_manage_wallets);
    setIsFormVisible(true);
  };

  const handleSave = async () => {
    if (!formEmail.trim()) {
      Alert.alert('Validasi', 'Email tidak boleh kosong.');
      return;
    }

    const permissions: UserPermissions = {
      can_input_expense: canInputExpense,
      can_input_income: canInputIncome,
      can_edit_own_trx: true,
      can_edit_all_trx: formRole === 'admin',
      can_delete_own_trx: true,
      can_view_reports: canViewReports,
      can_manage_categories: formRole === 'admin' || canManageCategories,
      can_manage_wallets: formRole === 'admin' || canManageWallets,
    };

    try {
      if (editingUser) {
        await updateUser(editingUser.id, formRole, permissions);
        Alert.alert('Sukses', 'Izin & data pengguna berhasil diperbarui.');
      } else {
        await createUser({
          email: formEmail.trim().toLowerCase(),
          roleType: formRole,
          permissions,
        });
        Alert.alert(
          'Sukses',
          `Akun ${formEmail.trim()} berhasil ditambahkan sebagai ${
            formRole === 'admin' ? 'Super Admin' : 'Anggota Keluarga'
          }.`
        );
      }
      setIsFormVisible(false);
      loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan pengguna.';
      Alert.alert('Error', message);
    }
  };

  const handleDelete = (u: User) => {
    if (u.roleType === 'admin' && users.filter((x) => x.roleType === 'admin').length <= 1) {
      Alert.alert('Perhatian', 'Tidak dapat menghapus Super Admin satu-satunya.');
      return;
    }

    Alert.alert(
      'Hapus Anggota Keluarga',
      `Apakah Anda yakin ingin menghapus akses untuk akun "${u.email}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            await deleteUser(u.id);
            loadData();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: themeColors.background,
            paddingTop: insets.top > 0 ? insets.top : Spacing.md,
            paddingBottom: insets.bottom > 0 ? insets.bottom : Spacing.md,
          },
        ]}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: themeColors.border }]}>
          <View>
            <Text style={[styles.headerTitle, { color: themeColors.text }]}>
              Manajemen Pengguna & Izin (RBAC)
            </Text>
            <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
              Kelola peran istri, anak, atau anggota keluarga lainnya
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.closeButton, { backgroundColor: isDark ? '#374151' : '#E5E7EB' }]}
            onPress={onClose}>
            <Text style={[styles.closeButtonText, { color: themeColors.text }]}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Top Action Bar */}
        <View style={styles.topBar}>
          <Text style={[styles.countText, { color: themeColors.textSecondary }]}>
            Total Anggota: {users.length}
          </Text>

          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: themeColors.primary }]}
            onPress={handleOpenAdd}>
            <Text style={styles.addButtonText}>+ Anggota Baru</Text>
          </TouchableOpacity>
        </View>

        {/* Form Modal/Card */}
        {isFormVisible && (
          <ScrollView
            style={styles.formCardWrapper}
            contentContainerStyle={[
              styles.formCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.primary,
              },
            ]}>
            <Text style={[styles.formTitle, { color: themeColors.primary }]}>
              {editingUser ? '✏️ Atur Izin Pengguna' : '👤 Tambah Anggota Keluarga'}
            </Text>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Email Akun
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    color: themeColors.text,
                    backgroundColor: isDark ? '#1F2937' : '#F9FAFB',
                    borderColor: themeColors.border,
                  },
                ]}
                placeholder="misal: istri@kaskita.local"
                placeholderTextColor={themeColors.textSecondary}
                value={formEmail}
                onChangeText={setFormEmail}
                editable={!editingUser}
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Peran (Role)
              </Text>
              <View style={styles.roleSelector}>
                <TouchableOpacity
                  style={[
                    styles.roleOption,
                    formRole === 'user' && {
                      backgroundColor: themeColors.primary,
                      borderColor: themeColors.primary,
                    },
                  ]}
                  onPress={() => setFormRole('user')}>
                  <Text
                    style={[
                      styles.roleOptionText,
                      { color: formRole === 'user' ? '#FFFFFF' : themeColors.text },
                    ]}>
                    Anggota Keluarga
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.roleOption,
                    formRole === 'admin' && {
                      backgroundColor: '#F59E0B',
                      borderColor: '#F59E0B',
                    },
                  ]}
                  onPress={() => setFormRole('admin')}>
                  <Text
                    style={[
                      styles.roleOptionText,
                      { color: formRole === 'admin' ? '#FFFFFF' : themeColors.text },
                    ]}>
                    Super Admin
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {formRole === 'user' && (
              <View style={styles.permsContainer}>
                <Text style={[styles.permsSectionTitle, { color: themeColors.text }]}>
                  Izin Hak Akses Khusus:
                </Text>

                <View style={styles.permRow}>
                  <Text style={[styles.permLabel, { color: themeColors.text }]}>
                    Boleh Catat Pengeluaran
                  </Text>
                  <Switch
                    value={canInputExpense}
                    onValueChange={setCanInputExpense}
                    trackColor={{ false: '#9CA3AF', true: themeColors.primary }}
                  />
                </View>

                <View style={styles.permRow}>
                  <Text style={[styles.permLabel, { color: themeColors.text }]}>
                    Boleh Catat Pemasukan
                  </Text>
                  <Switch
                    value={canInputIncome}
                    onValueChange={setCanInputIncome}
                    trackColor={{ false: '#9CA3AF', true: themeColors.primary }}
                  />
                </View>

                <View style={styles.permRow}>
                  <Text style={[styles.permLabel, { color: themeColors.text }]}>
                    Boleh Lihat Laporan Keuangan
                  </Text>
                  <Switch
                    value={canViewReports}
                    onValueChange={setCanViewReports}
                    trackColor={{ false: '#9CA3AF', true: themeColors.primary }}
                  />
                </View>
              </View>
            )}

            <View style={styles.formActions}>
              <TouchableOpacity
                style={[styles.cancelFormButton, { borderColor: themeColors.border }]}
                onPress={() => setIsFormVisible(false)}>
                <Text style={{ color: themeColors.textSecondary }}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveFormButton, { backgroundColor: themeColors.primary }]}
                onPress={handleSave}>
                <Text style={styles.saveFormButtonText}>Simpan Pengguna</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}

        {/* List of Users */}
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}>
          {users.map((item) => (
            <View
              key={item.id}
              style={[
                styles.userCard,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}>
              <View style={styles.userLeft}>
                <Text style={styles.userEmoji}>{item.isAdmin ? '👑' : '👤'}</Text>
                <View style={styles.userTexts}>
                  <Text style={[styles.userEmail, { color: themeColors.text }]}>
                    {item.email}
                  </Text>
                  <View style={styles.roleBadgeContainer}>
                    <View
                      style={[
                        styles.badge,
                        {
                          backgroundColor: item.isAdmin
                            ? '#FEF3C7'
                            : isDark
                            ? '#374151'
                            : '#E5E7EB',
                        },
                      ]}>
                      <Text
                        style={[
                          styles.badgeText,
                          { color: item.isAdmin ? '#B45309' : themeColors.text },
                        ]}>
                        {item.isAdmin ? 'Super Admin' : 'Anggota Keluarga'}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.userActions}>
                <TouchableOpacity
                  style={[
                    styles.actionIconButton,
                    { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' },
                  ]}
                  onPress={() => handleOpenEdit(item)}>
                  <Text style={styles.actionIcon}>⚙️</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.actionIconButton,
                    { backgroundColor: isDark ? '#450A0A' : '#FEE2E2' },
                  ]}
                  onPress={() => handleDelete(item)}>
                  <Text style={styles.actionIcon}>🗑️</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  topBar: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
  },
  addButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  formCardWrapper: {
    maxHeight: 380,
  },
  formCard: {
    marginHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    borderWidth: 1.5,
  },
  formTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: Spacing.sm,
  },
  formRow: {
    marginBottom: Spacing.sm,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  input: {
    height: 42,
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm,
    fontSize: 14,
  },
  roleSelector: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  roleOption: {
    flex: 1,
    height: 38,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roleOptionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  permsContainer: {
    marginVertical: Spacing.xs,
    paddingTop: Spacing.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E7EB',
  },
  permsSectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  permLabel: {
    fontSize: 13,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  cancelFormButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  saveFormButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: BorderRadius.sm,
  },
  saveFormButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  listContainer: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xl,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  userLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userEmoji: {
    fontSize: 24,
    marginRight: Spacing.sm,
  },
  userTexts: {
    flex: 1,
  },
  userEmail: {
    fontSize: 15,
    fontWeight: '700',
  },
  roleBadgeContainer: {
    flexDirection: 'row',
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  userActions: {
    flexDirection: 'row',
    gap: 4,
  },
  actionIconButton: {
    width: 32,
    height: 32,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIcon: {
    fontSize: 13,
  },
});
