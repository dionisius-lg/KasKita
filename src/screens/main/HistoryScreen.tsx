import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  Alert,
} from 'react-native';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { useSyncStore } from '../../store/useSyncStore';
import {
  database,
  seedInitialDatabase,
  deleteTransaction,
  Category,
  Wallet,
  Transaction,
} from '../../database';
import { formatRupiah, formatDateIndo, toISODateString } from '../../utils';
import { Q } from '@nozbe/watermelondb';

interface HistoryTransactionItem {
  id: string;
  title: string;
  category: string;
  emoji: string;
  wallet: string;
  amount: number;
  type: 'income' | 'expense';
  hasPhoto: boolean;
  dateObj: Date;
  dateKey: string;
}

interface GroupedTransactions {
  dateHeader: string;
  totalExpense: number;
  items: HistoryTransactionItem[];
}

export const HistoryScreen: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { syncState, performSync } = useSyncStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income'>('all');
  const [transactions, setTransactions] = useState<HistoryTransactionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadHistoryData = async () => {
    try {
      if (database) {
        await seedInitialDatabase(database);
        const transCollection = database.get<Transaction>('transactions');
        const dbItems = await transCollection.query(Q.sortBy('date', Q.desc)).fetch();

        const catCollection = database.get<Category>('categories');
        const walletCollection = database.get<Wallet>('wallets');

        const resolved: HistoryTransactionItem[] = [];

        for (const trx of dbItems) {
          let catName = 'Kategori';
          let catEmoji = '🏷️';
          let catType: 'expense' | 'income' = 'expense';
          let walletName = 'Dompet';

          try {
            const cat = await catCollection.find(trx.categoryId);
            catName = cat.name;
            catType = cat.type;
            catEmoji = cat.type === 'expense' ? '🛒' : '💰';
          } catch {
            // fallback
          }

          try {
            const w = await walletCollection.find(trx.walletId);
            walletName = w.name;
          } catch {
            // fallback
          }

          const trxDate = trx.date || new Date();
          resolved.push({
            id: trx.id,
            title: trx.note || catName,
            category: catName,
            emoji: catEmoji,
            wallet: walletName,
            amount: Math.abs(trx.amount),
            type: catType,
            hasPhoto: !!trx.imageUrl,
            dateObj: trxDate,
            dateKey: toISODateString(trxDate),
          });
        }

        setTransactions(resolved);
      }
    } catch (e) {
      console.warn('History fetch warning:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadHistoryData();

    // Subscribe to transactions changes
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      if (database) {
        subscription = database
          .get<Transaction>('transactions')
          .query()
          .observe()
          .subscribe(() => {
            loadHistoryData();
          });
      }
    } catch {
      // Mock environment
    }

    return () => {
      if (subscription) subscription.unsubscribe();
    };
  }, []);

  const handleDeleteItem = (item: HistoryTransactionItem) => {
    Alert.alert(
      'Hapus Catatan Transaksi',
      `Apakah Anda yakin ingin menghapus "${item.title}" (${formatRupiah(item.amount)})?\nSaldo dompet akan disesuaikan kembali secara otomatis.`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTransaction(item.id);
              Alert.alert('Dihapus', 'Transaksi telah dihapus dengan aman.');
              loadHistoryData();
            } catch (err) {
              console.error('Delete transaction error:', err);
              Alert.alert('Gagal', 'Terjadi kesalahan saat menghapus transaksi.');
            }
          },
        },
      ]
    );
  };

  // Grouping by date
  const todayKey = toISODateString(new Date());
  const yesterdayKey = toISODateString(new Date(Date.now() - 24 * 60 * 60 * 1000));

  const filteredItems = transactions.filter((item) => {
    const matchesQuery =
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.wallet.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || item.type === filterType;
    return matchesQuery && matchesType;
  });

  // Build groups
  const groupsMap = new Map<string, HistoryTransactionItem[]>();
  for (const item of filteredItems) {
    const existing = groupsMap.get(item.dateKey) || [];
    existing.push(item);
    groupsMap.set(item.dateKey, existing);
  }

  const groupedTransactions: GroupedTransactions[] = [];
  groupsMap.forEach((items, dateKey) => {
    let dateHeader = formatDateIndo(items[0].dateObj);
    if (dateKey === todayKey) {
      dateHeader = `Hari Ini - ${dateHeader}`;
    } else if (dateKey === yesterdayKey) {
      dateHeader = `Kemarin - ${dateHeader}`;
    }

    const totalExpense = items
      .filter((i) => i.type === 'expense')
      .reduce((sum, cur) => sum + cur.amount, 0);

    groupedTransactions.push({
      dateHeader,
      totalExpense,
      items,
    });
  });

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <AppHeader
        title="Riwayat Transaksi"
        subtitle="Semua Catatan Kas Keluarga"
        syncState={syncState}
        onSyncPress={async () => {
          const res = await performSync();
          if (res.success) {
            await loadHistoryData();
            Alert.alert('Sinkronisasi Berhasil', 'Riwayat transaksi terbaru telah diunduh dari cloud.');
          } else {
            Alert.alert('Info', 'Sedang offline atau sinkronisasi ditunda. Data lokal tetap aman.');
          }
        }}
      />

      {/* SEARCH BAR & FILTER PILLS */}
      <View
        style={[
          styles.filterSection,
          {
            backgroundColor: themeColors.surface,
            borderBottomColor: themeColors.border,
          },
        ]}>
        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: isDark ? '#1F2937' : '#F3F4F6',
              borderColor: themeColors.border,
            },
          ]}>
          <Text style={styles.searchIcon}>🔍</Text>
          <TextInput
            placeholder="Cari transaksi, dompet, atau kategori..."
            placeholderTextColor={themeColors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={[styles.searchInput, { color: themeColors.text }]}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Text style={{ color: themeColors.textSecondary }}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Filter Pills */}
        <View style={styles.filterPillsRow}>
          {(['all', 'expense', 'income'] as const).map((type) => {
            const isSelected = filterType === type;
            const label =
              type === 'all'
                ? 'Semua'
                : type === 'expense'
                ? 'Pengeluaran'
                : 'Pemasukan';

            return (
              <TouchableOpacity
                key={type}
                onPress={() => setFilterType(type)}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSelected
                      ? themeColors.primary
                      : isDark
                      ? '#374151'
                      : '#E5E7EB',
                  },
                ]}>
                <Text
                  style={[
                    styles.filterPillText,
                    {
                      color: isSelected ? '#FFFFFF' : themeColors.text,
                      fontWeight: isSelected ? '700' : '500',
                    },
                  ]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* TRANSACTION LIST GROUPED */}
      <ScrollView
        contentContainerStyle={styles.listContainer}
        showsVerticalScrollIndicator={false}>
        {groupedTransactions.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyEmoji}>🔍</Text>
            <Text style={[styles.emptyTitle, { color: themeColors.text }]}>
              Tidak Ada Transaksi Ditemukan
            </Text>
            <Text style={[styles.emptySubtitle, { color: themeColors.textSecondary }]}>
              {searchQuery
                ? `Tidak ada hasil yang cocok dengan "${searchQuery}".`
                : 'Belum ada transaksi pada kategori ini.'}
            </Text>
          </View>
        ) : (
          groupedTransactions.map((group, groupIdx) => (
            <View key={groupIdx} style={styles.groupWrapper}>
              {/* DATE GROUP HEADER */}
              <View style={styles.groupHeaderRow}>
                <Text style={[styles.groupDateText, { color: themeColors.textSecondary }]}>
                  {group.dateHeader}
                </Text>
                {group.totalExpense > 0 && (
                  <Text style={[styles.groupTotalText, { color: themeColors.danger }]}>
                    Total: - {formatRupiah(group.totalExpense)}
                  </Text>
                )}
              </View>

              {/* CARD OF ITEMS */}
              <View
                style={[
                  styles.groupCard,
                  {
                    backgroundColor: themeColors.surface,
                    borderColor: themeColors.border,
                  },
                ]}>
                {group.items.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    {idx > 0 && <View style={styles.divider} />}
                    <TouchableOpacity
                      onLongPress={() => handleDeleteItem(item)}
                      activeOpacity={0.8}
                      style={styles.itemRow}>
                      <View
                        style={[
                          styles.emojiBox,
                          {
                            backgroundColor:
                              item.type === 'expense' ? '#FEE2E2' : '#D1FAE5',
                          },
                        ]}>
                        <Text style={styles.emojiText}>{item.emoji}</Text>
                      </View>

                      <View style={styles.infoBox}>
                        <Text style={[styles.titleText, { color: themeColors.text }]}>
                          {item.title}
                        </Text>
                        <Text style={[styles.metaText, { color: themeColors.textSecondary }]}>
                          {item.category} • {item.wallet}
                          {item.hasPhoto ? ' 📸' : ''}
                        </Text>
                      </View>

                      <View style={styles.amountBox}>
                        <Text
                          style={[
                            styles.amountText,
                            {
                              color:
                                item.type === 'expense'
                                  ? themeColors.danger
                                  : themeColors.success,
                            },
                          ]}>
                          {item.type === 'expense' ? '- ' : '+ '}
                          {formatRupiah(item.amount)}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleDeleteItem(item)}
                          style={styles.deleteActionBtn}
                          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                          <Text style={styles.deleteActionText}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </TouchableOpacity>
                  </React.Fragment>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterSection: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm + 2,
    height: 42,
    marginBottom: Spacing.sm,
  },
  searchIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: Spacing.xs + 2,
  },
  filterPill: {
    paddingVertical: 6,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm + 4,
  },
  filterPillText: {
    fontSize: 13,
  },
  listContainer: {
    padding: Spacing.md,
    paddingBottom: 100,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
  },
  groupWrapper: {
    marginBottom: Spacing.md,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  groupDateText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  groupTotalText: {
    fontSize: 12,
    fontWeight: '600',
  },
  groupCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  emojiBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm + 2,
  },
  emojiText: {
    fontSize: 18,
  },
  infoBox: {
    flex: 1,
  },
  titleText: {
    fontSize: 14,
    fontWeight: '600',
  },
  metaText: {
    fontSize: 12,
    marginTop: 2,
  },
  amountBox: {
    alignItems: 'flex-end',
  },
  amountText: {
    fontSize: 14,
    fontWeight: '700',
  },
  deleteActionBtn: {
    marginTop: 4,
    padding: 2,
  },
  deleteActionText: {
    fontSize: 12,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
  },
});
