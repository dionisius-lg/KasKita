import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../store/useAlertStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius } from '../theme';
import {
  getWallets,
  createWallet,
  updateWalletName,
  deactivateWallet,
  reactivateWallet,
  deleteWallet,
  recalculateWalletBalance,
} from '../database/services/walletService';
import { Wallet } from '../database/models';
import { useSettingsStore, sortByOrder } from '../store/useSettingsStore';
import { formatRupiah } from '../utils';

interface WalletManagementModalProps {
  visible: boolean;
  onClose: () => void;
}

export const WalletManagementModal: React.FC<WalletManagementModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { setWalletOrder } = useSettingsStore();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);

  // Form inputs
  const [formName, setFormName] = useState('');
  const [formInitialBalance, setFormInitialBalance] = useState('');

  const loadData = async () => {
    try {
      const data = await getWallets(false); // Fetch all including inactive
      const currentOrder = useSettingsStore.getState().walletOrder;
      setWallets(sortByOrder(data, currentOrder));
    } catch {
      Alert.alert('Gagal', 'Tidak dapat memuat data dompet.');
    }
  };

  const handleMoveWallet = (walletId: string, direction: 'up' | 'down') => {
    const idx = wallets.findIndex((w) => w.id === walletId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= wallets.length) return;

    const nextIds = wallets.map((w) => w.id);
    [nextIds[idx], nextIds[targetIdx]] = [nextIds[targetIdx], nextIds[idx]];
    setWalletOrder(nextIds);
    setWallets(sortByOrder(wallets, nextIds));
  };

  useEffect(() => {
    if (visible) {
      loadData();
      setIsFormVisible(false);
      setEditingWallet(null);
    }
  }, [visible]);

  const handleOpenAdd = () => {
    setEditingWallet(null);
    setFormName('');
    setFormInitialBalance('0');
    setIsFormVisible(true);
  };

  const handleOpenEdit = (w: Wallet) => {
    setEditingWallet(w);
    setFormName(w.name);
    setIsFormVisible(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      Alert.alert('Validasi', 'Nama dompet / rekening tidak boleh kosong.');
      return;
    }

    try {
      if (editingWallet) {
        await updateWalletName(editingWallet.id, formName.trim());
        Alert.alert('Sukses', 'Nama dompet berhasil diperbarui.');
      } else {
        const balance = parseInt(formInitialBalance.replace(/[^0-9]/g, ''), 10) || 0;
        await createWallet({
          name: formName.trim(),
          initialBalance: balance,
        });
        Alert.alert('Sukses', 'Dompet / rekening baru berhasil ditambahkan.');
      }
      setIsFormVisible(false);
      loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan dompet.';
      Alert.alert('Error', message);
    }
  };

  const handleToggleActive = (w: Wallet) => {
    const actionText = w.isActive ? 'Nonaktifkan' : 'Aktifkan Kembali';
    Alert.alert(
      `Konfirmasi ${actionText}`,
      `Apakah Anda yakin ingin ${actionText.toLowerCase()} dompet "${w.name}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: actionText,
          style: w.isActive ? 'destructive' : 'default',
          onPress: async () => {
            if (w.isActive) {
              await deactivateWallet(w.id);
            } else {
              await reactivateWallet(w.id);
            }
            loadData();
          },
        },
      ]
    );
  };

  const handleRecalculate = async (w: Wallet) => {
    try {
      const newBal = await recalculateWalletBalance(w.id);
      Alert.alert(
        'Rekalkulasi Saldo Selesai',
        `Saldo dompet "${w.name}" disinkronkan kembali berdasarkan total riwayat transaksi:\n${formatRupiah(newBal)}`
      );
      loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal merekontruksi saldo.';
      Alert.alert('Error', message);
    }
  };

  const handleDeletePermanent = (w: Wallet) => {
    Alert.alert(
      'Hapus Dompet Permanen',
      `Hapus dompet "${w.name}"? Disarankan hanya dinonaktifkan agar data mutasi lama tetap terjaga.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Permanen',
          style: 'destructive',
          onPress: async () => {
            await deleteWallet(w.id);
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
              Master Data Dompet & Rekening
            </Text>
            <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
              Kelola rekening bersama, dompet tunai, dan e-wallet keluarga
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.closeButton, { backgroundColor: isDark ? '#374151' : '#E5E7EB' }]}
            onPress={onClose}>
            <Text style={[styles.closeButtonText, { color: themeColors.text }]}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Action Top Bar */}
        <View style={styles.topBar}>
          <Text style={[styles.countText, { color: themeColors.textSecondary }]}>
            Total Dompet: {wallets.length}
          </Text>

          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: themeColors.primary }]}
            onPress={handleOpenAdd}>
            <Text style={styles.addButtonText}>+ Dompet / Rekening Baru</Text>
          </TouchableOpacity>
        </View>

        {/* Form Input / Edit */}
        {isFormVisible && (
          <View
            style={[
              styles.formCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.primary,
              },
            ]}>
            <Text style={[styles.formTitle, { color: themeColors.primary }]}>
              {editingWallet ? 'Edit Nama Dompet' : 'Tambah Dompet / Rekening Baru'}
            </Text>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Nama Dompet / Bank / E-Wallet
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
                placeholder="Contoh: BCA Bersama, Dompet Tunai, GoPay..."
                placeholderTextColor={themeColors.textSecondary}
                value={formName}
                onChangeText={setFormName}
              />
            </View>

            {!editingWallet && (
              <View style={styles.formRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                  Saldo Awal (Opsional)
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
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={themeColors.textSecondary}
                  value={formInitialBalance}
                  onChangeText={setFormInitialBalance}
                />
              </View>
            )}

            <View style={styles.formActions}>
              <TouchableOpacity
                style={[
                  styles.cancelFormButton,
                  { borderColor: themeColors.border },
                ]}
                onPress={() => setIsFormVisible(false)}>
                <Text style={{ color: themeColors.textSecondary }}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveFormButton,
                  { backgroundColor: themeColors.primary },
                ]}
                onPress={handleSave}>
                <Text style={styles.saveFormButtonText}>Simpan</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* List of Wallets */}
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}>
          {wallets.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
                Belum ada dompet / rekening terdaftar.
              </Text>
            </View>
          ) : (
            wallets.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.walletCard,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.border,
                    opacity: item.isActive ? 1 : 0.6,
                  },
                ]}>
                <View style={styles.walletLeft}>
                  <Text style={styles.walletIcon}>💳</Text>
                  <View style={styles.walletTexts}>
                    <Text style={[styles.walletName, { color: themeColors.text }]}>
                      {item.name}
                    </Text>
                    <Text style={[styles.walletBalance, { color: themeColors.primary }]}>
                      Saldo: {formatRupiah(item.currentBalance)}
                    </Text>
                    <Text
                      style={[
                        styles.walletStatus,
                        {
                          color: item.isActive ? '#10B981' : '#EF4444',
                        },
                      ]}>
                      Status: {item.isActive ? 'Aktif' : 'Nonaktif'}
                    </Text>
                  </View>
                </View>

                {/* Actions */}
                <View style={styles.walletActions}>
                  <TouchableOpacity
                    disabled={idx === 0}
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                        opacity: idx === 0 ? 0.3 : 1,
                      },
                    ]}
                    onPress={() => handleMoveWallet(item.id, 'up')}
                    accessibilityLabel={`Naikkan ${item.name}`}>
                    <Text style={[styles.orderArrowText, { color: themeColors.text }]}>
                      ▲
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={idx === wallets.length - 1}
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                        opacity: idx === wallets.length - 1 ? 0.3 : 1,
                      },
                    ]}
                    onPress={() => handleMoveWallet(item.id, 'down')}
                    accessibilityLabel={`Turunkan ${item.name}`}>
                    <Text style={[styles.orderArrowText, { color: themeColors.text }]}>
                      ▼
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' },
                    ]}
                    onPress={() => handleOpenEdit(item)}>
                    <Text style={styles.actionIcon}>✏️</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' },
                    ]}
                    onPress={() => handleRecalculate(item)}>
                    <Text style={styles.actionIcon}>🔄</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: item.isActive
                          ? isDark
                            ? '#4B2A0E'
                            : '#FEF3C7'
                          : isDark
                          ? '#064E3B'
                          : '#D1FAE5',
                      },
                    ]}
                    onPress={() => handleToggleActive(item)}>
                    <Text style={styles.actionIcon}>
                      {item.isActive ? '⏸️' : '▶️'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.actionIconButton,
                      { backgroundColor: isDark ? '#450A0A' : '#FEE2E2' },
                    ]}
                    onPress={() => handleDeletePermanent(item)}>
                    <Text style={styles.actionIcon}>🗑️</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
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
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.xs,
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
  emptyContainer: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
  walletCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  walletLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.xs,
  },
  walletIcon: {
    fontSize: 24,
    marginRight: Spacing.sm,
  },
  walletTexts: {
    flex: 1,
  },
  walletName: {
    fontSize: 15,
    fontWeight: '700',
  },
  walletBalance: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  walletStatus: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  walletActions: {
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
  orderArrowText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
