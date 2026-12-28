import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius } from '../theme';
import { CloseIcon } from './Icons';

export interface CategoryPickerItem {
  id: string;
  name: string;
  type: 'expense' | 'income';
  groupName?: string;
}

interface CategoryPickerModalProps {
  visible: boolean;
  categories: CategoryPickerItem[];
  selectedCategoryId: string;
  accentColor: string;
  title?: string;
  onSelect: (categoryId: string) => void;
  onClose: () => void;
}

/**
 * Searchable overlay picker for selecting from the full list of categories.
 * Uses a fixed-height sheet with ScrollView inside the parent Modal so typing
 * in the search input never collapses or dismisses the list on Android.
 */
export const CategoryPickerModal: React.FC<CategoryPickerModalProps> = ({
  visible,
  categories,
  selectedCategoryId,
  accentColor,
  title = 'Pilih Kategori',
  onSelect,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? Colors.dark : Colors.light;
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setSearchQuery('');
    }
  }, [visible]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.groupName && c.groupName.toLowerCase().includes(q))
    );
  }, [categories, searchQuery]);

  if (!visible) return null;

  return (
    <View style={styles.overlay}>
      <TouchableOpacity
        style={styles.backdrop}
        activeOpacity={1}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.md),
          },
        ]}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
          <TouchableOpacity
            onPress={onClose}
            style={[
              styles.closeBtn,
              { backgroundColor: isDark ? '#334155' : '#F1F5F9' },
            ]}
            accessibilityLabel="Tutup Daftar Kategori">
            <CloseIcon color={theme.text} size={18} />
          </TouchableOpacity>
        </View>

        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Cari nama atau grup kategori..."
          placeholderTextColor={theme.textSecondary}
          style={[
            styles.searchInput,
            {
              backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
              color: theme.text,
              borderColor: theme.border,
            },
          ]}
        />

        <ScrollView
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {filtered.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Kategori tidak ditemukan.
              </Text>
            </View>
          ) : (
            filtered.map((item) => {
              const isSelected = item.id === selectedCategoryId;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  activeOpacity={0.75}
                  style={[
                    styles.itemRow,
                    {
                      backgroundColor: isSelected
                        ? accentColor + '18'
                        : isDark
                        ? '#1E293B'
                        : '#F8FAFC',
                      borderColor: isSelected ? accentColor : theme.border,
                    },
                  ]}>
                  <View style={styles.itemTextCol}>
                    <Text
                      style={[
                        styles.itemName,
                        {
                          color: isSelected ? accentColor : theme.text,
                          fontWeight: isSelected ? '700' : '600',
                        },
                      ]}>
                      {item.name}
                    </Text>
                    {item.groupName ? (
                      <Text
                        style={[
                          styles.itemGroup,
                          { color: theme.textSecondary },
                        ]}>
                        {item.groupName}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected ? (
                    <Text style={[styles.selectedMark, { color: accentColor }]}>
                      Dipilih
                    </Text>
                  ) : null}
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    elevation: 30,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    height: '78%',
    zIndex: 2,
    elevation: 32,
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInput: {
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
    marginBottom: Spacing.sm,
  },
  listScroll: {
    flex: 1,
  },
  listContent: {
    paddingBottom: Spacing.md,
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  itemTextCol: {
    flex: 1,
    marginRight: 8,
  },
  itemName: {
    fontSize: 14,
  },
  itemGroup: {
    fontSize: 11,
    marginTop: 2,
  },
  selectedMark: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
  },
  emptyText: {
    fontSize: 13,
  },
});
