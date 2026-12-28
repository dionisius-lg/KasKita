import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  useColorScheme,
} from 'react-native';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { AppHeader } from '../../components/AppHeader';
import { useSyncStore } from '../../store/useSyncStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  database,
  seedInitialDatabase,
  Category,
  Transaction,
  isTransferCategory,
} from '../../database';
import {
  getCycleDateRange,
  formatRupiah,
  formatDateIndo,
} from '../../utils';
import { Q } from '@nozbe/watermelondb';

interface CategoryReport {
  id: string;
  name: string;
  amount: number;
  percentage: number;
  color: string;
  emoji: string;
}

const CATEGORY_META: Record<string, { color: string; emoji: string }> = {
  'cat-makan': { color: '#F97316', emoji: '🍲' },
  'cat-belanja': { color: '#3B82F6', emoji: '🛒' },
  'cat-transport': { color: '#8B5CF6', emoji: '🚗' },
  'cat-tagihan': { color: '#F59E0B', emoji: '💡' },
  'cat-istri': { color: '#EC4899', emoji: '👑' },
  'cat-tabungan': { color: '#10B981', emoji: '💰' },
  'cat-hiburan': { color: '#6366F1', emoji: '🎬' },
  'cat-kesehatan': { color: '#EF4444', emoji: '💊' },
};

const PALETTE = [
  '#EC4899',
  '#3B82F6',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#14B8A6',
  '#F97316',
  '#6366F1',
];

export const ReportsScreen: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { syncState, performSync } = useSyncStore();
  const { cutoffDay } = useSettingsStore();

  const [categories, setCategories] = useState<CategoryReport[]>([]);
  const [totalExpense, setTotalExpense] = useState<number>(0);
  const [cycleLabel, setCycleLabel] = useState<string>('Siklus Berjalan');

  const loadReportsData = async () => {
    try {
      if (database) {
        await seedInitialDatabase(database);
        const cycle = getCycleDateRange(new Date(), cutoffDay);
        setCycleLabel(
          `Siklus Cut-off Tgl ${cutoffDay} (${formatDateIndo(cycle.startDate)} - ${formatDateIndo(
            cycle.endDate
          )})`
        );

        const transCollection = database.get<Transaction>('transactions');
        const catCollection = database.get<Category>('categories');

        // Fetch all transactions in current active cycle
        const cycleTransactions = await transCollection
          .query(
            Q.where('date', Q.gte(cycle.startDate.getTime())),
            Q.where('date', Q.lte(cycle.endDate.getTime()))
          )
          .fetch();

        // Group expenses by category
        const expenseMap: Record<string, number> = {};
        let total = 0;

        for (const trx of cycleTransactions) {
          if (isTransferCategory(trx.categoryId)) {
            continue;
          }
          try {
            const cat = await catCollection.find(trx.categoryId);
            if (cat.type === 'expense') {
              const amount = Math.abs(trx.amount);
              expenseMap[trx.categoryId] = (expenseMap[trx.categoryId] || 0) + amount;
              total += amount;
            }
          } catch {
            // fallback
          }
        }

        setTotalExpense(total);

        // Build report breakdown items
        const reportList: CategoryReport[] = [];
        let colorIdx = 0;

        for (const catId of Object.keys(expenseMap)) {
          const amount = expenseMap[catId];
          const pct = total > 0 ? Math.round((amount / total) * 100) : 0;
          let catName = 'Pengeluaran Lain';
          const meta = CATEGORY_META[catId] || {
            color: PALETTE[colorIdx % PALETTE.length],
            emoji: '💸',
          };
          colorIdx++;

          try {
            const cat = await catCollection.find(catId);
            catName = cat.name;
          } catch {
            // fallback
          }

          reportList.push({
            id: catId,
            name: catName,
            amount,
            percentage: pct,
            color: meta.color,
            emoji: meta.emoji,
          });
        }

        // Sort largest to smallest
        reportList.sort((a, b) => b.amount - a.amount);
        setCategories(reportList);
      }
    } catch (err) {
      console.warn('Reports load error:', err);
    }
  };

  useEffect(() => {
    loadReportsData();

    // Subscribe to transactions changes for real-time reactivity
    let subscription: { unsubscribe: () => void } | null = null;
    try {
      if (database) {
        const handleDbChange = () => {
          loadReportsData();
        };
        subscription =
          typeof database.withChangesForTables === 'function'
            ? database
                .withChangesForTables(['transactions', 'categories'])
                .subscribe(handleDbChange)
            : database
                .get<Transaction>('transactions')
                .query()
                .observe()
                .subscribe(handleDbChange);
      }
    } catch {
      // Ignore in mock environment
    }

    return () => {
      if (subscription) subscription.unsubscribe();
    };
  }, [cutoffDay]);

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <AppHeader
        title="Laporan Pengeluaran"
        subtitle={cycleLabel}
        syncState={syncState}
        onSyncPress={() => performSync()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* TOTAL EXPENSE HERO */}
        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          <Text style={[styles.summaryLabel, { color: themeColors.textSecondary }]}>
            Total Pengeluaran Siklus Ini
          </Text>
          <Text style={[styles.summaryAmount, { color: themeColors.danger }]}>
            {formatRupiah(totalExpense)}
          </Text>
          <Text style={[styles.summaryNote, { color: themeColors.textSecondary }]}>
            Mencakup seluruh pengeluaran dan alokasi dana keluar dari kas bersama.
          </Text>

          {/* MULTI-SEGMENT PROPORTION BAR */}
          {categories.length > 0 ? (
            <View style={styles.multiBarContainer}>
              {categories.map((cat) => (
                <View
                  key={cat.id}
                  style={[
                    styles.barSegment,
                    {
                      backgroundColor: cat.color,
                      flex: Math.max(1, cat.percentage),
                    },
                  ]}
                />
              ))}
            </View>
          ) : (
            <View
              style={[
                styles.emptyBar,
                { backgroundColor: isDark ? '#374151' : '#E5E7EB' },
              ]}
            />
          )}
        </View>

        {/* CATEGORY BREAKDOWN LIST */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>
            Rincian Kategori Pengeluaran
          </Text>
          <Text style={[styles.sectionCaption, { color: themeColors.textSecondary }]}>
            Urut dari Terbesar
          </Text>
        </View>

        {categories.length > 0 ? (
          <View
            style={[
              styles.breakdownCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}>
            {categories.map((cat, index) => (
              <React.Fragment key={cat.id}>
                {index > 0 ? (
                  <View
                    style={[
                      styles.divider,
                      { backgroundColor: themeColors.border },
                    ]}
                  />
                ) : null}
                <View style={styles.categoryRow}>
                  {/* Emoji with category color background */}
                  <View
                    style={[
                      styles.colorDot,
                      { backgroundColor: cat.color },
                    ]}>
                    <Text style={styles.dotEmoji}>{cat.emoji}</Text>
                  </View>

                  {/* Name & Progress bar */}
                  <View style={styles.categoryInfo}>
                    <View style={styles.catTitleRow}>
                      <Text style={[styles.catName, { color: themeColors.text }]}>
                        {cat.name}
                      </Text>
                      <Text style={[styles.catPercentage, { color: cat.color }]}>
                        {cat.percentage}%
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.miniBarBg,
                        { backgroundColor: isDark ? '#374151' : '#E5E7EB' },
                      ]}>
                      <View
                        style={[
                          styles.miniBarFill,
                          {
                            backgroundColor: cat.color,
                            width: `${cat.percentage}%`,
                          },
                        ]}
                      />
                    </View>
                  </View>

                  {/* Amount */}
                  <Text style={[styles.catAmount, { color: themeColors.text }]}>
                    {formatRupiah(cat.amount)}
                  </Text>
                </View>
              </React.Fragment>
            ))}
          </View>
        ) : (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}>
            <Text style={styles.emptyEmoji}>📊</Text>
            <Text style={[styles.emptyTitle, { color: themeColors.text }]}>
              Belum Ada Pengeluaran
            </Text>
            <Text style={[styles.emptySubtitle, { color: themeColors.textSecondary }]}>
              Belum ada transaksi pengeluaran yang tercatat pada siklus bulan ini. Setiap pengeluaran yang Anda catat akan otomatis dikelompokkan di sini.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.md,
    paddingBottom: 100,
  },
  summaryCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  summaryLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  summaryAmount: {
    fontSize: 30,
    fontWeight: '800',
    marginVertical: Spacing.xs,
  },
  summaryNote: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: Spacing.md,
  },
  multiBarContainer: {
    height: 12,
    borderRadius: 6,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  emptyBar: {
    height: 12,
    borderRadius: 6,
  },
  barSegment: {
    height: '100%',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  sectionCaption: {
    fontSize: 12,
  },
  breakdownCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
  },
  colorDot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  dotEmoji: {
    fontSize: 16,
  },
  categoryInfo: {
    flex: 1,
    marginRight: Spacing.md,
  },
  catTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  catName: {
    fontSize: 14,
    fontWeight: '600',
  },
  catPercentage: {
    fontSize: 12,
    fontWeight: '700',
  },
  miniBarBg: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  miniBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  catAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: Spacing.md,
  },
  emptyCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyEmoji: {
    fontSize: 44,
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: Spacing.xs,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
});
