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
  getReminders,
  createReminder,
  updateReminder,
  deactivateReminder,
  reactivateReminder,
  deleteReminder,
  resolveReminderForMonth,
  unresolveReminderForMonth,
} from '../database/services/reminderService';
import Reminder from '../database/models/Reminder';
import { useSettingsStore, sortByOrder } from '../store/useSettingsStore';
import { formatRupiah } from '../utils';

interface ReminderManagementModalProps {
  visible: boolean;
  onClose: () => void;
  onDataChanged?: () => void;
}

export const ReminderManagementModal: React.FC<ReminderManagementModalProps> = ({
  visible,
  onClose,
  onDataChanged,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const currentYearMonth = new Date().toISOString().slice(0, 7); // e.g. '2026-10'

  const { setReminderOrder } = useSettingsStore();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);

  // Form states
  const [formTitle, setFormTitle] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDueDate, setFormDueDate] = useState('20');

  const loadData = async () => {
    try {
      const data = await getReminders(false); // fetch all including inactive
      const currentOrder = useSettingsStore.getState().reminderOrder;
      setReminders(sortByOrder(data, currentOrder));
      if (onDataChanged) {
        onDataChanged();
      }
    } catch {
      Alert.alert('Gagal', 'Tidak dapat memuat data pengingat tagihan.');
    }
  };

  const handleMoveReminder = (reminderId: string, direction: 'up' | 'down') => {
    const idx = reminders.findIndex((r) => r.id === reminderId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= reminders.length) return;

    const nextIds = reminders.map((r) => r.id);
    [nextIds[idx], nextIds[targetIdx]] = [nextIds[targetIdx], nextIds[idx]];
    setReminderOrder(nextIds);
    setReminders(sortByOrder(reminders, nextIds));
    onDataChanged?.();
  };

  useEffect(() => {
    if (visible) {
      loadData();
      setIsFormVisible(false);
      setEditingReminder(null);
    }
  }, [visible]);

  const handleOpenAdd = () => {
    setEditingReminder(null);
    setFormTitle('');
    setFormAmount('450000');
    setFormDueDate('20');
    setIsFormVisible(true);
  };

  const handleOpenEdit = (r: Reminder) => {
    setEditingReminder(r);
    setFormTitle(r.title);
    setFormAmount(r.amount ? r.amount.toString() : '');
    setFormDueDate(r.dueDate.toString());
    setIsFormVisible(true);
  };

  const handleSave = async () => {
    if (!formTitle.trim()) {
      Alert.alert('Validasi', 'Nama tagihan tidak boleh kosong.');
      return;
    }

    const parsedDue = parseInt(formDueDate.replace(/[^0-9]/g, ''), 10) || 20;
    const clampedDue = Math.min(31, Math.max(1, parsedDue));
    const parsedAmount = parseInt(formAmount.replace(/[^0-9]/g, ''), 10) || 0;

    try {
      if (editingReminder) {
        await updateReminder(editingReminder.id, {
          title: formTitle.trim(),
          amount: parsedAmount,
          dueDate: clampedDue,
        });
        Alert.alert('Sukses', 'Pengingat tagihan berhasil diperbarui.');
      } else {
        await createReminder({
          title: formTitle.trim(),
          amount: parsedAmount,
          dueDate: clampedDue,
        });
        Alert.alert('Sukses', 'Pengingat tagihan baru berhasil ditambahkan.');
      }
      setIsFormVisible(false);
      loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan tagihan.';
      Alert.alert('Error', message);
    }
  };

  const handleToggleResolved = async (r: Reminder) => {
    const isResolved = r.isResolvedForMonth(currentYearMonth);
    try {
      if (isResolved) {
        await unresolveReminderForMonth(r.id);
      } else {
        await resolveReminderForMonth(r.id, currentYearMonth);
      }
      loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal mengubah status lunas.';
      Alert.alert('Error', message);
    }
  };

  const handleToggleActive = (r: Reminder) => {
    const actionText = r.isActive ? 'Nonaktifkan' : 'Aktifkan Kembali';
    Alert.alert(
      `Konfirmasi ${actionText}`,
      `Apakah Anda yakin ingin ${actionText.toLowerCase()} tagihan "${r.title}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: actionText,
          style: r.isActive ? 'destructive' : 'default',
          onPress: async () => {
            if (r.isActive) {
              await deactivateReminder(r.id);
            } else {
              await reactivateReminder(r.id);
            }
            loadData();
          },
        },
      ]
    );
  };

  const handleDeletePermanent = (r: Reminder) => {
    Alert.alert(
      'Hapus Pengingat Tagihan',
      `Hapus tagihan "${r.title}" secara permanen?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Permanen',
          style: 'destructive',
          onPress: async () => {
            await deleteReminder(r.id);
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
              Master Data Pengingat Tagihan
            </Text>
            <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
              Daftar tagihan rutin bulanan (Listrik, WiFi, Air, BPJS, dll.)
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
            Total Tagihan: {reminders.length}
          </Text>

          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: themeColors.primary }]}
            onPress={handleOpenAdd}>
            <Text style={styles.addButtonText}>+ Tagihan Rutin Baru</Text>
          </TouchableOpacity>
        </View>

        {/* Form Modal/Card */}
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
              {editingReminder ? 'Edit Tagihan Rutin' : 'Tambah Tagihan Rutin Baru'}
            </Text>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Nama Tagihan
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
                placeholder="misal: Listrik PLN, WiFi Indihome, BPJS..."
                placeholderTextColor={themeColors.textSecondary}
                value={formTitle}
                onChangeText={setFormTitle}
              />
            </View>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Perkiraan Nominal (Rp)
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
                placeholder="450000"
                placeholderTextColor={themeColors.textSecondary}
                value={formAmount}
                onChangeText={(t) => setFormAmount(t.replace(/[^0-9]/g, ''))}
              />
            </View>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Tanggal Jatuh Tempo Bulanan (1 s/d 31)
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
                placeholder="20"
                placeholderTextColor={themeColors.textSecondary}
                value={formDueDate}
                onChangeText={(t) => setFormDueDate(t.replace(/[^0-9]/g, ''))}
                maxLength={2}
              />
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={[styles.cancelFormButton, { borderColor: themeColors.border }]}
                onPress={() => setIsFormVisible(false)}>
                <Text style={{ color: themeColors.textSecondary }}>Batal</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveFormButton, { backgroundColor: themeColors.primary }]}
                onPress={handleSave}>
                <Text style={styles.saveFormButtonText}>Simpan Tagihan</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* List of Reminders */}
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}>
          {reminders.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
                Belum ada pengingat tagihan rutin terdaftar.
              </Text>
            </View>
          ) : (
            reminders.map((item, idx) => {
              const isResolved = item.isResolvedForMonth(currentYearMonth);
              return (
                <View
                  key={item.id}
                  style={[
                    styles.reminderCard,
                    {
                      backgroundColor: themeColors.surface,
                      borderColor: themeColors.border,
                      opacity: item.isActive ? 1 : 0.6,
                    },
                  ]}>
                  <View style={styles.reminderLeft}>
                    <Text style={styles.reminderEmoji}>🔔</Text>
                    <View style={styles.reminderTexts}>
                      <Text style={[styles.reminderTitle, { color: themeColors.text }]}>
                        {item.title}
                      </Text>
                      <Text style={[styles.reminderAmount, { color: themeColors.primary }]}>
                        {formatRupiah(item.amount || 0)} • Jatuh tempo tgl {item.dueDate}
                      </Text>
                      <View style={styles.badgesRow}>
                        <View
                          style={[
                            styles.statusBadge,
                            {
                              backgroundColor: isResolved
                                ? isDark
                                  ? '#064E3B'
                                  : '#D1FAE5'
                                : isDark
                                ? '#78350F'
                                : '#FEF3C7',
                            },
                          ]}>
                          <Text
                            style={[
                              styles.statusBadgeText,
                              { color: isResolved ? '#10B981' : '#D97706' },
                            ]}>
                            {isResolved ? 'Lunas Bulan Ini' : 'Perlu Dibayar'}
                          </Text>
                        </View>
                        {!item.isActive && (
                          <View
                            style={[
                              styles.statusBadge,
                              { backgroundColor: isDark ? '#374151' : '#E5E7EB' },
                            ]}>
                            <Text
                              style={[
                                styles.statusBadgeText,
                                { color: themeColors.textSecondary },
                              ]}>
                              Nonaktif
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>

                  <View style={styles.reminderActions}>
                    <TouchableOpacity
                      disabled={idx === 0}
                      style={[
                        styles.actionIconButton,
                        {
                          backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                          opacity: idx === 0 ? 0.3 : 1,
                        },
                      ]}
                      onPress={() => handleMoveReminder(item.id, 'up')}
                      accessibilityLabel={`Naikkan ${item.title}`}>
                      <Text style={[styles.orderArrowText, { color: themeColors.text }]}>
                        ▲
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      disabled={idx === reminders.length - 1}
                      style={[
                        styles.actionIconButton,
                        {
                          backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                          opacity: idx === reminders.length - 1 ? 0.3 : 1,
                        },
                      ]}
                      onPress={() => handleMoveReminder(item.id, 'down')}
                      accessibilityLabel={`Turunkan ${item.title}`}>
                      <Text style={[styles.orderArrowText, { color: themeColors.text }]}>
                        ▼
                      </Text>
                    </TouchableOpacity>

                    {/* Toggle paid status */}
                    <TouchableOpacity
                      style={[
                        styles.actionIconButton,
                        {
                          backgroundColor: isResolved
                            ? isDark
                              ? '#064E3B'
                              : '#D1FAE5'
                            : isDark
                            ? '#1F2937'
                            : '#F3F4F6',
                        },
                      ]}
                      onPress={() => handleToggleResolved(item)}>
                      <Text style={styles.actionIcon}>
                        {isResolved ? '✓' : '💳'}
                      </Text>
                    </TouchableOpacity>

                    {/* Edit */}
                    <TouchableOpacity
                      style={[
                        styles.actionIconButton,
                        { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' },
                      ]}
                      onPress={() => handleOpenEdit(item)}>
                      <Text style={styles.actionIcon}>✏️</Text>
                    </TouchableOpacity>

                    {/* Toggle Active */}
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

                    {/* Delete */}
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
              );
            })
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
  reminderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  reminderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.xs,
  },
  reminderEmoji: {
    fontSize: 22,
    marginRight: Spacing.sm,
  },
  reminderTexts: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  reminderAmount: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  badgesRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  reminderActions: {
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
