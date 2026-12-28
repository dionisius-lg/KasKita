import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SectionList,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  Animated,
  PanResponder,
  ActivityIndicator,
} from 'react-native';
import { AppAlert as Alert } from '../../store/useAlertStore';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { DatePickerModal } from '../../components/DatePickerModal';
import { ImagePreviewModal } from '../../components/ImagePreviewModal';
import { PressableScale } from '../../components/PressableScale';
import { useSyncStore } from '../../store/useSyncStore';
import { useTransactionModalStore } from '../../store/useTransactionModalStore';
import {
  database,
  seedInitialDatabase,
  deleteTransaction,
  isTransferCategory,
  Category,
  Wallet,
  Transaction,
} from '../../database';
import { formatRupiah, formatDateIndo, toISODateString } from '../../utils';
import { Q } from '@nozbe/watermelondb';

const PAGE_SIZE = 25;

const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

interface HistoryTransactionItem {
  id: string;
  title: string;
  category: string;
  categoryId: string;
  wallet: string;
  walletId: string;
  amount: number;
  type: 'income' | 'expense' | 'transfer';
  note?: string;
  imageUrl?: string;
  hasPhoto: boolean;
  dateObj: Date;
  dateKey: string;
}

interface TransactionSection {
  title: string;
  totalExpense: number;
  data: HistoryTransactionItem[];
}

const toYearMonth = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export const HistoryScreen: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { syncState, performSync } = useSyncStore();
  const { openModal } = useTransactionModalStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income'>('all');
  const [selectedMonth, setSelectedMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [showMonthPicker, setShowMonthPicker] = useState(false);

  const [availableYearMonths, setAvailableYearMonths] = useState<string[]>([
    toYearMonth(new Date()),
  ]);
  const [transactions, setTransactions] = useState<HistoryTransactionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [hasMore, setHasMore] = useState<boolean>(true);
  const [previewImage, setPreviewImage] = useState<{
    uri: string;
    title: string;
  } | null>(null);

  const slideAnim = useRef(new Animated.Value(0)).current;
  const offsetRef = useRef<number>(0);

  const loadAvailableMonths = useCallback(async () => {
    try {
      if (!database) return;
      const ymSet = new Set<string>();
      ymSet.add(toYearMonth(new Date()));

      const trxCollection = database.get<Transaction>('transactions');
      const rawQuery = trxCollection.query(
        Q.unsafeSqlQuery(
          "SELECT DISTINCT strftime('%Y-%m', date / 1000, 'unixepoch', 'localtime') AS ym FROM transactions WHERE _status != 'deleted' AND date IS NOT NULL ORDER BY ym ASC"
        )
      );

      if (typeof rawQuery.unsafeFetchRaw === 'function') {
        const rows = (await rawQuery.unsafeFetchRaw()) as Array<{ ym?: string }>;
        for (const row of rows) {
          if (row.ym) {
            ymSet.add(row.ym);
          }
        }
      } else {
        const allTrx = await trxCollection.query(Q.sortBy('date', Q.desc)).fetch();
        for (const trx of allTrx) {
          if (trx.date) {
            ymSet.add(toYearMonth(trx.date));
          }
        }
      }

      setAvailableYearMonths(Array.from(ymSet).sort());
    } catch {
      // Ignore in mock environment
    }
  }, []);

  const loadMonthPage = useCallback(
    async (monthDate: Date, reset: boolean) => {
      if (!database) {
        setIsLoading(false);
        return;
      }

      if (reset) {
        setIsLoading(true);
        offsetRef.current = 0;
        setHasMore(true);
      } else {
        setIsLoadingMore(true);
      }

      try {
        await seedInitialDatabase(database);

        const year = monthDate.getFullYear();
        const month = monthDate.getMonth();
        const monthStart = new Date(year, month, 1, 0, 0, 0, 0).getTime();
        const monthEnd = new Date(year, month + 1, 0, 23, 59, 59, 999).getTime();

        const currentOffset = reset ? 0 : offsetRef.current;

        const [dbItems, allCats, allWallets] = await Promise.all([
          database
            .get<Transaction>('transactions')
            .query(
              Q.where('date', Q.gte(monthStart)),
              Q.where('date', Q.lte(monthEnd)),
              Q.sortBy('date', Q.desc),
              Q.skip(currentOffset),
              Q.take(PAGE_SIZE)
            )
            .fetch(),
          database.get<Category>('categories').query().fetch(),
          database.get<Wallet>('wallets').query().fetch(),
        ]);

        const catMap = new Map<string, Category>();
        for (const c of allCats) {
          catMap.set(c.id, c);
        }
        const walletMap = new Map<string, Wallet>();
        for (const w of allWallets) {
          walletMap.set(w.id, w);
        }

        const resolved: HistoryTransactionItem[] = dbItems.map((trx) => {
          const cat = catMap.get(trx.categoryId);
          const wallet = walletMap.get(trx.walletId);
          const isTransfer = isTransferCategory(trx.categoryId);
          const catName = isTransfer ? 'Transfer' : cat?.name || 'Pengeluaran';
          const trxType: 'income' | 'expense' | 'transfer' = isTransfer
            ? 'transfer'
            : cat?.type || 'expense';
          const trxDate = trx.date || new Date();

          return {
            id: trx.id,
            title: trx.note || catName,
            category: catName,
            categoryId: trx.categoryId,
            wallet: wallet?.name || 'Dompet',
            walletId: trx.walletId,
            amount: Math.abs(trx.amount),
            type: trxType,
            note: trx.note,
            imageUrl: trx.imageUrl,
            hasPhoto: !!trx.imageUrl,
            dateObj: trxDate,
            dateKey: toISODateString(trxDate),
          };
        });

        offsetRef.current = currentOffset + resolved.length;
        setHasMore(resolved.length === PAGE_SIZE);
        setTransactions((prev) => (reset ? resolved : [...prev, ...resolved]));
      } catch (e) {
        console.warn('History fetch warning:', e);
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    loadAvailableMonths();
    loadMonthPage(selectedMonth, true);

    let subscription: { unsubscribe: () => void } | null = null;
    try {
      if (database) {
        const handleDbChange = () => {
          loadAvailableMonths();
          loadMonthPage(selectedMonth, true);
        };
        subscription =
          typeof database.withChangesForTables === 'function'
            ? database
                .withChangesForTables(['transactions', 'wallets', 'categories'])
                .subscribe(handleDbChange)
            : database
                .get<Transaction>('transactions')
                .query()
                .observe()
                .subscribe(handleDbChange);
      }
    } catch {
      // Mock environment
    }

    return () => {
      if (subscription) subscription.unsubscribe();
    };
  }, [selectedMonth, loadAvailableMonths, loadMonthPage]);

  const currentYm = toYearMonth(selectedMonth);
  const currentIdx = availableYearMonths.indexOf(currentYm);
  const canGoPrev = currentIdx > 0;
  const canGoNext = currentIdx >= 0 && currentIdx < availableYearMonths.length - 1;

  const animateMonthSwitch = useCallback(
    (direction: 'prev' | 'next') => {
      const targetIdx = direction === 'prev' ? currentIdx - 1 : currentIdx + 1;
      if (targetIdx < 0 || targetIdx >= availableYearMonths.length) {
        return;
      }

      const targetYm = availableYearMonths[targetIdx];
      const [yStr, mStr] = targetYm.split('-');
      const nextDate = new Date(Number(yStr), Number(mStr) - 1, 1);

      const exitX = direction === 'prev' ? 40 : -40;
      Animated.timing(slideAnim, {
        toValue: exitX,
        duration: 130,
        useNativeDriver: true,
      }).start(() => {
        setSelectedMonth(nextDate);
        slideAnim.setValue(-exitX);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }).start();
      });
    },
    [currentIdx, availableYearMonths, slideAnim]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dx) > 25 && Math.abs(gestureState.dy) < 20,
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dx > 60 && canGoPrev) {
            animateMonthSwitch('prev');
          } else if (gestureState.dx < -60 && canGoNext) {
            animateMonthSwitch('next');
          }
        },
      }),
    [canGoPrev, canGoNext, animateMonthSwitch]
  );

  const handleSyncPress = async () => {
    const res = await performSync();
    if (res.success) {
      await loadAvailableMonths();
      await loadMonthPage(selectedMonth, true);
    }
  };

  const handleEditTransaction = (item: HistoryTransactionItem) => {
    if (item.type === 'transfer') {
      Alert.alert(
        'Info Transfer',
        'Transaksi transfer tidak dapat diedit. Tahan (long-press) untuk menghapus jika ada kesalahan.'
      );
      return;
    }

    openModal({
      editTransactionId: item.id,
      type: item.type,
      amount: item.amount,
      categoryId: item.categoryId,
      walletId: item.walletId,
      date: item.dateObj,
      note: item.note,
      imageUrl: item.imageUrl,
      isExpanded: true,
    });
  };

  const handleDeleteTransaction = (id: string, title: string) => {
    Alert.alert(
      'Hapus Transaksi?',
      `Yakin ingin menghapus catatan "${title}"? Saldo dompet akan disesuaikan kembali.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTransaction(id);
            } catch {
              Alert.alert('Gagal', 'Tidak dapat menghapus transaksi.');
            }
          },
        },
      ]
    );
  };

  const sections = useMemo<TransactionSection[]>(() => {
    const filtered = transactions.filter((item) => {
      if (filterType !== 'all' && item.type !== filterType) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.wallet.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const groupedMap = new Map<string, { items: HistoryTransactionItem[]; dateObj: Date }>();
    for (const item of filtered) {
      if (!groupedMap.has(item.dateKey)) {
        groupedMap.set(item.dateKey, { items: [], dateObj: item.dateObj });
      }
      groupedMap.get(item.dateKey)!.items.push(item);
    }

    const result: TransactionSection[] = [];
    groupedMap.forEach((val) => {
      const totalExpense = val.items
        .filter((i) => i.type === 'expense')
        .reduce((acc, cur) => acc + cur.amount, 0);

      result.push({
        title: formatDateIndo(val.dateObj),
        totalExpense,
        data: val.items,
      });
    });

    return result;
  }, [transactions, filterType, searchQuery]);

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <AppHeader
        title="Riwayat Transaksi"
        subtitle="Catatan Mutasi Keluarga"
        syncState={syncState}
        onSyncPress={handleSyncPress}
      />

      {/* Month Navigator & DatePicker Trigger */}
      <View
        style={[
          styles.monthBar,
          {
            backgroundColor: themeColors.surface,
            borderBottomColor: themeColors.border,
          },
        ]}>
        <TouchableOpacity
          onPress={() => animateMonthSwitch('prev')}
          disabled={!canGoPrev}
          style={[styles.monthNavBtn, !canGoPrev && { opacity: 0.3 }]}>
          <Text style={[styles.monthNavText, { color: themeColors.text }]}>‹</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setShowMonthPicker(true)}
          style={styles.monthLabelBtn}>
          <Text style={[styles.monthLabelText, { color: themeColors.text }]}>
            {MONTH_NAMES[selectedMonth.getMonth()]} {selectedMonth.getFullYear()} ▾
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => animateMonthSwitch('next')}
          disabled={!canGoNext}
          style={[styles.monthNavBtn, !canGoNext && { opacity: 0.3 }]}>
          <Text style={[styles.monthNavText, { color: themeColors.text }]}>›</Text>
        </TouchableOpacity>
      </View>

      {/* Search & Filter Pills */}
      <View style={[styles.filterHeader, { backgroundColor: themeColors.surface }]}>
        <TextInput
          style={[
            styles.searchInput,
            {
              backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
              color: themeColors.text,
            },
          ]}
          placeholder="Cari catatan, kategori, dompet..."
          placeholderTextColor={themeColors.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />

        <View style={styles.pillRow}>
          {(['all', 'expense', 'income'] as const).map((type) => {
            const active = filterType === type;
            const label =
              type === 'all' ? 'Semua' : type === 'expense' ? 'Pengeluaran' : 'Pemasukan';
            return (
              <TouchableOpacity
                key={type}
                onPress={() => setFilterType(type)}
                style={[
                  styles.pillButton,
                  {
                    backgroundColor: active
                      ? themeColors.primary
                      : isDark
                      ? '#1F2937'
                      : '#F3F4F6',
                  },
                ]}>
                <Text
                  style={[
                    styles.pillText,
                    { color: active ? '#FFFFFF' : themeColors.textSecondary },
                  ]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Swipeable Lazy-Loaded Transaction List */}
      <Animated.View
        {...panResponder.panHandlers}
        style={[styles.listWrapper, { transform: [{ translateX: slideAnim }] }]}>
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          onEndReached={() => {
            if (!isLoading && !isLoadingMore && hasMore) {
              loadMonthPage(selectedMonth, false);
            }
          }}
          onEndReachedThreshold={0.4}
          renderSectionHeader={({ section }) => (
            <View style={styles.dateHeaderRow}>
              <Text style={[styles.dateHeaderText, { color: themeColors.textSecondary }]}>
                {section.title}
              </Text>
              {section.totalExpense > 0 ? (
                <Text style={[styles.dateTotalText, { color: themeColors.textSecondary }]}>
                  Keluar: {formatRupiah(section.totalExpense)}
                </Text>
              ) : null}
            </View>
          )}
          renderItem={({ item }) => (
            <PressableScale
              onPress={() => handleEditTransaction(item)}
              onLongPress={() => handleDeleteTransaction(item.id, item.title)}
              style={[
                styles.trxItem,
                {
                  backgroundColor: themeColors.surface,
                  borderColor: themeColors.border,
                },
              ]}>
              <View style={styles.trxDetails}>
                <Text
                  style={[styles.trxTitle, { color: themeColors.text }]}
                  numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.trxMetaRow}>
                  <Text style={[styles.trxMeta, { color: themeColors.textSecondary }]}>
                    {item.category} • {item.wallet}
                  </Text>
                  {item.hasPhoto && item.imageUrl ? (
                    <TouchableOpacity
                      onPress={() =>
                        setPreviewImage({
                          uri: item.imageUrl!,
                          title: item.title,
                        })
                      }
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={[
                        styles.receiptChip,
                        { backgroundColor: themeColors.primary + '1A' },
                      ]}>
                      <Text
                        style={[styles.receiptChipText, { color: themeColors.primary }]}>
                        Lihat Struk
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <Text
                style={[
                  styles.trxAmount,
                  {
                    color:
                      item.type === 'transfer'
                        ? themeColors.text
                        : item.type === 'expense'
                        ? themeColors.danger
                        : themeColors.success,
                  },
                ]}>
                {item.type === 'transfer'
                  ? formatRupiah(item.amount)
                  : `${item.type === 'expense' ? '-' : '+'} ${formatRupiah(item.amount)}`}
              </Text>
            </PressableScale>
          )}
          ListFooterComponent={
            isLoadingMore ? (
              <ActivityIndicator
                size="small"
                color={themeColors.primary}
                style={{ marginVertical: Spacing.md }}
              />
            ) : undefined
          }
          ListEmptyComponent={
            isLoading ? (
              <ActivityIndicator
                size="large"
                color={themeColors.primary}
                style={{ marginTop: Spacing.xl }}
              />
            ) : (
              <View style={styles.emptyState}>
                <Text style={[styles.emptyTitle, { color: themeColors.text }]}>
                  Tidak Ada Transaksi
                </Text>
                <Text style={[styles.emptySub, { color: themeColors.textSecondary }]}>
                  Belum ada catatan yang cocok pada bulan ini.
                </Text>
              </View>
            )
          }
        />
      </Animated.View>

      <DatePickerModal
        visible={showMonthPicker}
        value={selectedMonth}
        mode="month"
        availableYearMonths={availableYearMonths}
        onSelect={(date) =>
          setSelectedMonth(new Date(date.getFullYear(), date.getMonth(), 1))
        }
        onClose={() => setShowMonthPicker(false)}
      />

      <ImagePreviewModal
        visible={!!previewImage}
        imageUri={previewImage?.uri}
        title={previewImage?.title}
        onClose={() => setPreviewImage(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
  },
  monthNavBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthNavText: {
    fontSize: 22,
    fontWeight: '600',
  },
  monthLabelBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
  },
  monthLabelText: {
    fontSize: 15,
    fontWeight: '700',
  },
  filterHeader: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  searchInput: {
    height: 42,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    fontSize: 14,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.sm,
  },
  pillButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  listWrapper: {
    flex: 1,
  },
  listContent: {
    padding: Spacing.md,
    paddingBottom: 110,
  },
  dateHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
    paddingHorizontal: 2,
  },
  dateHeaderText: {
    fontSize: 13,
    fontWeight: '700',
  },
  dateTotalText: {
    fontSize: 12,
    fontWeight: '500',
  },
  trxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  trxDetails: {
    flex: 1,
    marginRight: Spacing.sm,
  },
  trxTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  trxMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  trxMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  receiptChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  receiptChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  trxAmount: {
    fontSize: 15,
    fontWeight: '700',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptySub: {
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
});
