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
  getCategories,
  createCategory,
  updateCategory,
  deactivateCategory,
  reactivateCategory,
  deleteCategory,
} from '../database/services/categoryService';
import { Category } from '../database/models';
import { useSettingsStore, sortByCategoryOrder } from '../store/useSettingsStore';

interface CategoryManagementModalProps {
  visible: boolean;
  onClose: () => void;
}

export const CategoryManagementModal: React.FC<CategoryManagementModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { setCategoryOrder } = useSettingsStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income'>('all');
  const [isFormVisible, setIsFormVisible] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  // Form states
  const [formName, setFormName] = useState('');
  const [formGroup, setFormGroup] = useState('');
  const [formType, setFormType] = useState<'expense' | 'income'>('expense');

  const loadData = async () => {
    try {
      const data = await getCategories(undefined, false); // Fetch all including inactive
      const currentOrder = useSettingsStore.getState().categoryOrder;
      setCategories(sortByCategoryOrder(data, currentOrder));
    } catch {
      Alert.alert('Gagal', 'Tidak dapat memuat data kategori.');
    }
  };

  useEffect(() => {
    if (visible) {
      loadData();
      setIsFormVisible(false);
      setEditingCategory(null);
    }
  }, [visible]);

  const handleOpenAdd = () => {
    setEditingCategory(null);
    setFormName('');
    setFormGroup('Kebutuhan Harian');
    setFormType('expense');
    setIsFormVisible(true);
  };

  const handleOpenEdit = (cat: Category) => {
    setEditingCategory(cat);
    setFormName(cat.name);
    setFormGroup(cat.groupName);
    setFormType(cat.type);
    setIsFormVisible(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) {
      Alert.alert('Validasi', 'Nama kategori tidak boleh kosong.');
      return;
    }

    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, formName.trim(), formGroup.trim() || undefined);
        Alert.alert('Sukses', 'Kategori berhasil diperbarui.');
      } else {
        await createCategory({
          name: formName.trim(),
          groupName: formGroup.trim() || 'Umum',
          type: formType,
        });
        Alert.alert('Sukses', 'Kategori baru berhasil ditambahkan.');
      }
      setIsFormVisible(false);
      loadData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan kategori.';
      Alert.alert('Error', message);
    }
  };

  const handleToggleActive = (cat: Category) => {
    const actionText = cat.isActive ? 'Nonaktifkan' : 'Aktifkan Kembali';
    Alert.alert(
      `Konfirmasi ${actionText}`,
      `Apakah Anda yakin ingin ${actionText.toLowerCase()} kategori "${cat.name}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: actionText,
          style: cat.isActive ? 'destructive' : 'default',
          onPress: async () => {
            if (cat.isActive) {
              await deactivateCategory(cat.id);
            } else {
              await reactivateCategory(cat.id);
            }
            loadData();
          },
        },
      ]
    );
  };

  const handleDeletePermanent = (cat: Category) => {
    Alert.alert(
      'Hapus Kategori Permanen',
      `Hapus kategori "${cat.name}"? Transaksi lama yang menggunakan kategori ini akan tetap tersimpan namun kategori akan terhapus. Disarankan hanya dinonaktifkan.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Permanen',
          style: 'destructive',
          onPress: async () => {
            await deleteCategory(cat.id);
            loadData();
          },
        },
      ]
    );
  };

  const filteredCategories = categories.filter((c) => {
    if (filterType === 'all') return true;
    return c.type === filterType;
  });

  const handleMoveCategory = (catId: string, direction: 'up' | 'down') => {
    const filteredIdx = filteredCategories.findIndex((c) => c.id === catId);
    if (filteredIdx === -1) return;
    const targetFilteredIdx = direction === 'up' ? filteredIdx - 1 : filteredIdx + 1;
    if (targetFilteredIdx < 0 || targetFilteredIdx >= filteredCategories.length) return;

    const targetId = filteredCategories[targetFilteredIdx].id;
    const fullIds = categories.map((c) => c.id);
    const fullIdxA = fullIds.indexOf(catId);
    const fullIdxB = fullIds.indexOf(targetId);
    if (fullIdxA === -1 || fullIdxB === -1) return;

    const nextIds = [...fullIds];
    [nextIds[fullIdxA], nextIds[fullIdxB]] = [nextIds[fullIdxB], nextIds[fullIdxA]];

    setCategoryOrder(nextIds);
    setCategories(sortByCategoryOrder(categories, nextIds));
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
              Master Data Kategori
            </Text>
            <Text style={[styles.headerSubtitle, { color: themeColors.textSecondary }]}>
              Kelola kategori pemasukan & pengeluaran keluarga
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.closeButton, { backgroundColor: isDark ? '#374151' : '#E5E7EB' }]}
            onPress={onClose}>
            <Text style={[styles.closeButtonText, { color: themeColors.text }]}>✕</Text>
          </TouchableOpacity>
        </View>

        {/* Action Top Bar & Filter Tabs */}
        <View style={styles.topBar}>
          <View style={styles.filterTabs}>
            {(['all', 'expense', 'income'] as const).map((t) => (
              <TouchableOpacity
                key={t}
                onPress={() => setFilterType(t)}
                style={[
                  styles.filterTab,
                  filterType === t && {
                    backgroundColor: themeColors.primary,
                  },
                ]}>
                <Text
                  style={[
                    styles.filterTabText,
                    {
                      color:
                        filterType === t
                          ? '#FFFFFF'
                          : themeColors.textSecondary,
                    },
                  ]}>
                  {t === 'all'
                    ? 'Semua'
                    : t === 'expense'
                    ? 'Pengeluaran'
                    : 'Pemasukan'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.addButton, { backgroundColor: themeColors.primary }]}
            onPress={handleOpenAdd}>
            <Text style={styles.addButtonText}>+ Kategori Baru</Text>
          </TouchableOpacity>
        </View>

        {/* Input / Edit Form Panel */}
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
              {editingCategory ? '✏️ Edit Kategori' : '✨ Tambah Kategori Baru'}
            </Text>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Nama Kategori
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
                placeholder="Contoh: Belanja Bulanan, Servis Motor..."
                placeholderTextColor={themeColors.textSecondary}
                value={formName}
                onChangeText={setFormName}
              />
            </View>

            <View style={styles.formRow}>
              <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                Kelompok / Grup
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
                placeholder="Contoh: Kebutuhan Pokok, Hiburan, Kendaraan..."
                placeholderTextColor={themeColors.textSecondary}
                value={formGroup}
                onChangeText={setFormGroup}
              />
            </View>

            {!editingCategory && (
              <View style={styles.formRow}>
                <Text style={[styles.inputLabel, { color: themeColors.textSecondary }]}>
                  Tipe Aliran Dana
                </Text>
                <View style={styles.typeSelector}>
                  <TouchableOpacity
                    style={[
                      styles.typeOption,
                      formType === 'expense' && {
                        backgroundColor: '#EF4444',
                        borderColor: '#EF4444',
                      },
                    ]}
                    onPress={() => setFormType('expense')}>
                    <Text
                      style={[
                        styles.typeOptionText,
                        {
                          color:
                            formType === 'expense'
                              ? '#FFFFFF'
                              : themeColors.text,
                        },
                      ]}>
                      Pengeluaran
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.typeOption,
                      formType === 'income' && {
                        backgroundColor: '#10B981',
                        borderColor: '#10B981',
                      },
                    ]}
                    onPress={() => setFormType('income')}>
                    <Text
                      style={[
                        styles.typeOptionText,
                        {
                          color:
                            formType === 'income'
                              ? '#FFFFFF'
                              : themeColors.text,
                        },
                      ]}>
                      Pemasukan
                    </Text>
                  </TouchableOpacity>
                </View>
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

        {/* List of Categories */}
        <ScrollView
          style={styles.listContainer}
          contentContainerStyle={styles.listContent}>
          {filteredCategories.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: themeColors.textSecondary }]}>
                Tidak ada kategori dalam filter ini.
              </Text>
            </View>
          ) : (
            filteredCategories.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.categoryCard,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.border,
                    opacity: item.isActive ? 1 : 0.6,
                  },
                ]}>
                <View style={styles.categoryLeft}>
                  <View
                    style={[
                      styles.typeBadge,
                      {
                        backgroundColor:
                          item.type === 'expense'
                            ? isDark
                              ? '#7F1D1D'
                              : '#FEE2E2'
                            : isDark
                            ? '#064E3B'
                            : '#D1FAE5',
                      },
                    ]}>
                    <Text
                      style={[
                        styles.typeBadgeText,
                        {
                          color:
                            item.type === 'expense'
                              ? '#EF4444'
                              : '#10B981',
                        },
                      ]}>
                      {item.type === 'expense' ? 'KELUAR' : 'MASUK'}
                    </Text>
                  </View>
                  <View style={styles.categoryTexts}>
                    <Text
                      style={[
                        styles.categoryName,
                        { color: themeColors.text },
                      ]}>
                      {item.name}
                    </Text>
                    <Text
                      style={[
                        styles.categoryGroup,
                        { color: themeColors.textSecondary },
                      ]}>
                      Grup: {item.groupName || '-'} • Status:{' '}
                      <Text
                        style={{
                          color: item.isActive ? '#10B981' : '#EF4444',
                          fontWeight: '700',
                        }}>
                        {item.isActive ? 'Aktif' : 'Nonaktif'}
                      </Text>
                    </Text>
                  </View>
                </View>

                {/* Actions */}
                <View style={styles.categoryActions}>
                  <TouchableOpacity
                    disabled={idx === 0}
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                        opacity: idx === 0 ? 0.3 : 1,
                      },
                    ]}
                    onPress={() => handleMoveCategory(item.id, 'up')}
                    accessibilityLabel={`Naikkan ${item.name}`}>
                    <Text style={[styles.orderArrowText, { color: themeColors.text }]}>
                      ▲
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    disabled={idx === filteredCategories.length - 1}
                    style={[
                      styles.actionIconButton,
                      {
                        backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
                        opacity: idx === filteredCategories.length - 1 ? 0.3 : 1,
                      },
                    ]}
                    onPress={() => handleMoveCategory(item.id, 'down')}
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
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: BorderRadius.sm,
    padding: 2,
  },
  filterTab: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm - 2,
  },
  filterTabText: {
    fontSize: 11,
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
  typeSelector: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  typeOption: {
    flex: 1,
    height: 38,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeOptionText: {
    fontSize: 13,
    fontWeight: '600',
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
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.sm,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  categoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: Spacing.xs,
  },
  typeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    marginRight: Spacing.xs,
  },
  typeBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  categoryTexts: {
    flex: 1,
  },
  categoryName: {
    fontSize: 14,
    fontWeight: '700',
  },
  categoryGroup: {
    fontSize: 11,
    marginTop: 2,
  },
  categoryActions: {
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
