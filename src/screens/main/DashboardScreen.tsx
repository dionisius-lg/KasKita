import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../../store/useAlertStore';
import { Colors, Spacing, BorderRadius } from '../../theme';
import { AppHeader, SyncState } from '../../components/AppHeader';
import { PressableScale } from '../../components/PressableScale';
import { useTransactionModalStore } from '../../store/useTransactionModalStore';
import { useSettingsStore, sortByOrder } from '../../store/useSettingsStore';
import { useSyncStore } from '../../store/useSyncStore';
import {
  database,
  seedInitialDatabase,
  getCycleTransactionSummary,
  getRecentTransactions,
  getUnresolvedReminders,
  Category,
  Wallet,
  Transaction,
  Reminder,
} from '../../database';
import {
  getCycleDateRange,
  calculateBudgetStatus,
  formatRupiah,
  formatDateIndo,
} from '../../utils';

interface DisplayRecentTransaction {
  id: string;
  categoryName: string;
  categoryEmoji: string;
  categoryType: 'expense' | 'income';
  walletName: string;
  amount: number;
  dateStr: string;
  note?: string;
  hasPhoto: boolean;
}

export const DashboardScreen: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { syncState, performSync } = useSyncStore();
  const { targetBudget, cutoffDay, reminderOrder } = useSettingsStore();

  // Dynamic Dashboard States
  const [totalExpense, setTotalExpense] = useState<number>(0);
  const [totalIncome, setTotalIncome] = useState<number>(0);
  const [recentTransactions, setRecentTransactions] = useState<DisplayRecentTransaction[]>([]);
  const [daysRemaining, setDaysRemaining] = useState<number>(14);
  const [unresolvedReminders, setUnresolvedReminders] = useState<Reminder[]>([]);

  const { openModal } = useTransactionModalStore();

  const loadDashboardData = async () => {
    try {
      if (database) {
        await seedInitialDatabase(database);
        const cycle = getCycleDateRange(new Date(), cutoffDay);
        setDaysRemaining(cycle.daysRemaining);

        // Fetch live cycle summary
        const summary = await getCycleTransactionSummary(cycle.startDate, cycle.endDate);
        setTotalExpense(summary.totalExpense);
        setTotalIncome(summary.totalIncome);

        // Fetch 3 recent transactions
        const recents = await getRecentTransactions(3);
        const resolvedRecents: DisplayRecentTransaction[] = [];

        const catCollection = database.get<Category>('categories');
        const walletCollection = database.get<Wallet>('wallets');

        for (const trx of recents) {
          let catName = 'Pengeluaran';
          let catEmoji = '💸';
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

          resolvedRecents.push({
            id: trx.id,
            categoryName: catName,
            categoryEmoji: catEmoji,
            categoryType: catType,
            walletName,
            amount: Math.abs(trx.amount),
            dateStr: formatDateIndo(trx.date || new Date()),
            note: trx.note,
            hasPhoto: !!trx.imageUrl,
          });
        }

        setRecentTransactions(resolvedRecents);

        // Fetch unresolved reminders for the current month
        const currentYearMonth = new Date().toISOString().slice(0, 7);
        const unresolved = await getUnresolvedReminders(currentYearMonth);
        setUnresolvedReminders(sortByOrder(unresolved, reminderOrder));
      }
    } catch (e) {
      console.warn('Dashboard data fetch warning:', e);
    }
  };

  useEffect(() => {
    loadDashboardData();

    // Subscribe to transactions & reminders observables for real-time reactivity
    let trxSub: { unsubscribe: () => void } | null = null;
    let reminderSub: { unsubscribe: () => void } | null = null;
    try {
      if (database) {
        const handleDbChange = () => {
          loadDashboardData();
        };
        trxSub =
          typeof database.withChangesForTables === 'function'
            ? database
                .withChangesForTables(['transactions', 'wallets', 'categories'])
                .subscribe(handleDbChange)
            : database
                .get<Transaction>('transactions')
                .query()
                .observe()
                .subscribe(handleDbChange);

        reminderSub =
          typeof database.withChangesForTables === 'function'
            ? database
                .withChangesForTables(['reminders'])
                .subscribe(handleDbChange)
            : database
                .get<Reminder>('reminders')
                .query()
                .observe()
                .subscribe(handleDbChange);
      }
    } catch {
      // Ignore in mock environment
    }

    return () => {
      if (trxSub) trxSub.unsubscribe();
      if (reminderSub) reminderSub.unsubscribe();
    };
  }, [cutoffDay, reminderOrder]);

  // Compute budget status via budgetCalculator
  const budgetStatus = calculateBudgetStatus(targetBudget, totalExpense, daysRemaining);

  const getProgressColor = () => {
    switch (budgetStatus.warningLevel) {
      case 'overlimit':
      case 'danger':
        return themeColors.danger;
      case 'warning':
        return themeColors.warning;
      case 'normal':
      default:
        return themeColors.success;
    }
  };

  const handleSyncPress = async () => {
    const res = await performSync();
    if (res.success) {
      await loadDashboardData();
      Alert.alert(
        'Sinkronisasi Berhasil',
        'Data kas keluarga telah tersinkronisasi dengan server cloud Supabase.'
      );
    } else {
      Alert.alert(
        'Sinkronisasi Tertunda',
        `${res.error || 'Gagal sinkronisasi data'}. Data Anda tetap tersimpan dengan aman di database lokal HP.`
      );
    }
  };

  const handleReminderPress = () => {
    if (unresolvedReminders.length > 0) {
      const topReminder = unresolvedReminders[0];
      openModal({
        type: 'expense',
        amount: topReminder.amount || 0,
        categoryId: 'cat-tagihan',
        note: `Bayar ${topReminder.title} Periode Bulan Ini`,
        isExpanded: true,
        reminderId: topReminder.id,
      });
    } else {
      Alert.alert(
        'Semua Tagihan Selesai',
        'Tidak ada pengingat tagihan aktif yang tertunda untuk bulan ini.'
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: themeColors.background }]}>
      <AppHeader
        title="KasKita"
        subtitle="Kas Keluarga Kita"
        syncState={syncState}
        hasUnresolvedReminders={unresolvedReminders.length > 0}
        onSyncPress={handleSyncPress}
        onReminderPress={handleReminderPress}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* HERO BUDGET CARD */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: budgetStatus.isOverLimit ? themeColors.danger : themeColors.border,
            },
          ]}>
          <Text style={[styles.heroLabel, { color: themeColors.textSecondary }]}>
            Sisa Budget Bulan Ini (Cut-off Tgl {cutoffDay})
          </Text>
          <Text
            style={[
              styles.heroAmount,
              { color: budgetStatus.isOverLimit ? themeColors.danger : themeColors.primary },
            ]}>
            {formatRupiah(budgetStatus.remainingBudget)}
          </Text>

          {/* 3-Color Dynamic Progress Bar */}
          <View style={styles.progressContainer}>
            <View
              style={[
                styles.progressBarBackground,
                { backgroundColor: isDark ? '#374151' : '#E5E7EB' },
              ]}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    backgroundColor: getProgressColor(),
                    width: `${Math.min(100, Math.max(0, budgetStatus.budgetRatio * 100))}%`,
                  },
                ]}
              />
            </View>
            <View style={styles.progressLabels}>
              <Text style={[styles.progressRatioText, { color: getProgressColor() }]}>
                {budgetStatus.isOverLimit
                  ? 'Limit Terlampaui!'
                  : `${Math.round(budgetStatus.budgetRatio * 100)}% Tersisa`}
              </Text>
              <Text style={[styles.progressMaxText, { color: themeColors.textSecondary }]}>
                Target: {formatRupiah(targetBudget)}
              </Text>
            </View>
          </View>

          {/* Daily remaining sub-metric */}
          <View
            style={[
              styles.dailyBudgetBox,
              { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' },
            ]}>
            <Text style={[styles.dailyLabel, { color: themeColors.textSecondary }]}>
              Jatah Harian ({daysRemaining} hari lagi)
            </Text>
            <Text style={[styles.dailyAmount, { color: themeColors.text }]}>
              {formatRupiah(budgetStatus.dailyBudget)} / hari
            </Text>
          </View>
        </View>

        {/* Over-limit warning banner (when remaining budget <= 0) */}
        {budgetStatus.isOverLimit ? (
          <View
            style={[
              styles.overLimitWarningCard,
              {
                backgroundColor: isDark ? 'rgba(127, 29, 29, 0.35)' : '#FEE2E2',
                borderColor: isDark ? '#EF4444' : '#F87171',
              },
            ]}>
            <Text style={styles.overLimitWarningEmoji}>🚨</Text>
            <View style={styles.overLimitWarningContent}>
              <Text style={[styles.overLimitWarningTitle, { color: isDark ? '#FCA5A5' : '#991B1B' }]}>
                Perhatian: Anggaran Melebihi Batas (100%)!
              </Text>
              <Text style={[styles.overLimitWarningText, { color: isDark ? '#FECACA' : '#B91C1C' }]}>
                Total pengeluaran telah melampaui target anggaran sebesar{' '}
                <Text style={{ fontWeight: '700' }}>
                  {formatRupiah(Math.abs(budgetStatus.remainingBudget))}
                </Text>
                . Mohon kendalikan pengeluaran sampai tanggal cut-off ({cutoffDay}).
              </Text>
            </View>
          </View>
        ) : null}

        {/* Quick stats (Income & Expense) */}
        <View style={styles.statsRow}>
          <View
            style={[
              styles.statCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}>
            <Text style={[styles.statLabel, { color: themeColors.textSecondary }]}>
              Total Pengeluaran
            </Text>
            <Text style={[styles.statValue, { color: themeColors.danger }]}>
              - {formatRupiah(totalExpense)}
            </Text>
          </View>

          <View
            style={[
              styles.statCard,
              {
                backgroundColor: themeColors.surface,
                borderColor: themeColors.border,
              },
            ]}>
            <Text style={[styles.statLabel, { color: themeColors.textSecondary }]}>
              Total Pemasukan
            </Text>
            <Text style={[styles.statValue, { color: themeColors.success }]}>
              + {formatRupiah(totalIncome)}
            </Text>
          </View>
        </View>

        {/* REMINDER ALERT BANNER */}
        {unresolvedReminders.length > 0 && (
          <PressableScale
            onPress={handleReminderPress}
            style={[
              styles.reminderBanner,
              {
                backgroundColor: isDark ? '#312E81' : '#EEF2FF',
                borderColor: themeColors.primary,
              },
            ]}>
            <View style={styles.reminderDot} />
            <View style={styles.reminderTextContainer}>
              <Text style={[styles.reminderTitle, { color: themeColors.primary }]}>
                {unresolvedReminders.length === 1
                  ? '1 Tagihan Rutin Perlu Diselesaikan'
                  : `${unresolvedReminders.length} Tagihan Rutin Perlu Diselesaikan`}
              </Text>
              <Text style={[styles.reminderSubtitle, { color: themeColors.text }]}>
                {unresolvedReminders[0].title}
                {unresolvedReminders[0].amount ? ` (${formatRupiah(unresolvedReminders[0].amount)})` : ''} jatuh tempo tgl {unresolvedReminders[0].dueDate}. Klik untuk bayar.
              </Text>
            </View>
          </PressableScale>
        )}

        {/* Recent transactions (latest 3) */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: themeColors.text }]}>
            3 Transaksi Terakhir
          </Text>
          <Text style={[styles.sectionCaption, { color: themeColors.textSecondary }]}>
            Riwayat Live
          </Text>
        </View>

        <View
          style={[
            styles.recentTransactionsCard,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
            },
          ]}>
          {recentTransactions.length === 0 ? (
            <View style={styles.emptyRecentCard}>
              <Text style={styles.emptyRecentEmoji}>📝</Text>
              <Text style={[styles.emptyRecentTitle, { color: themeColors.text }]}>
                Belum ada transaksi
              </Text>
              <Text style={[styles.emptyRecentSubtitle, { color: themeColors.textSecondary }]}>
                Tekan tombol (+) di bawah untuk mencatat pengeluaran atau pemasukan pertama.
              </Text>
            </View>
          ) : (
            recentTransactions.map((item, index) => (
              <React.Fragment key={item.id}>
                {index > 0 && <View style={styles.trxDivider} />}
                <View style={styles.trxItem}>
                  <View
                    style={[
                      styles.trxIcon,
                      {
                        backgroundColor:
                          item.categoryType === 'expense' ? '#FEE2E2' : '#D1FAE5',
                      },
                    ]}>
                    <Text style={styles.trxEmoji}>{item.categoryEmoji}</Text>
                  </View>
                  <View style={styles.trxDetails}>
                    <Text style={[styles.trxTitle, { color: themeColors.text }]}>
                      {item.note || item.categoryName}
                    </Text>
                    <Text style={[styles.trxMeta, { color: themeColors.textSecondary }]}>
                      {item.walletName} • {item.dateStr}
                      {item.hasPhoto ? ' 📸' : ''}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.trxAmount,
                      {
                        color:
                          item.categoryType === 'expense'
                            ? themeColors.danger
                            : themeColors.success,
                      },
                    ]}>
                    {item.categoryType === 'expense' ? '- ' : '+ '}
                    {formatRupiah(item.amount)}
                  </Text>
                </View>
              </React.Fragment>
            ))
          )}
        </View>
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
    paddingBottom: 100, // Space for bottom tab bar and central FAB
  },
  heroCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.md,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  heroLabel: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '800',
    marginVertical: Spacing.xs,
    letterSpacing: -0.5,
  },
  progressContainer: {
    marginTop: Spacing.sm,
  },
  progressBarBackground: {
    height: 10,
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 5,
  },
  progressLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.xs,
  },
  progressRatioText: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressMaxText: {
    fontSize: 12,
  },
  dailyBudgetBox: {
    marginTop: Spacing.md,
    padding: Spacing.sm + 2,
    borderRadius: BorderRadius.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dailyLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  dailyAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  statCard: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '700',
  },
  reminderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  reminderDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
    marginRight: Spacing.sm + 2,
  },
  reminderTextContainer: {
    flex: 1,
  },
  reminderTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  reminderSubtitle: {
    fontSize: 12,
    marginTop: 2,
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
  recentTransactionsCard: {
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.md,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  emptyRecentCard: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  emptyRecentEmoji: {
    fontSize: 32,
    marginBottom: Spacing.xs,
  },
  emptyRecentTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptyRecentSubtitle: {
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: Spacing.md,
  },
  trxItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
  },
  trxIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm + 4,
  },
  trxEmoji: {
    fontSize: 18,
  },
  trxDetails: {
    flex: 1,
  },
  trxTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  trxMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  trxAmount: {
    fontSize: 14,
    fontWeight: '700',
  },
  trxDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
    marginVertical: 4,
  },
  overLimitWarningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  overLimitWarningEmoji: {
    fontSize: 28,
    marginRight: Spacing.sm + 4,
  },
  overLimitWarningContent: {
    flex: 1,
  },
  overLimitWarningTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  overLimitWarningText: {
    fontSize: 12,
    lineHeight: 17,
  },
});
