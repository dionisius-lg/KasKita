import React from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  useColorScheme,
} from 'react-native';
import { Colors, Spacing, BorderRadius } from '../theme';
import { formatRupiah } from '../utils';

export interface BudgetLimitDetails {
  targetBudget: number;
  currentExpense: number;
  newExpenseAmount: number;
  projectedExpense: number;
  projectedDeficit: number;
  daysRemaining: number;
  cutoffDay: number;
}

export interface BudgetLimitBlockerModalProps {
  visible: boolean;
  details: BudgetLimitDetails | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const BudgetLimitBlockerModal: React.FC<BudgetLimitBlockerModalProps> = ({
  visible,
  details,
  onConfirm,
  onCancel,
}) => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  if (!details) {
    return null;
  }

  const {
    targetBudget,
    currentExpense,
    newExpenseAmount,
    projectedExpense,
    projectedDeficit,
    daysRemaining,
    cutoffDay,
  } = details;

  const percentageUsed = targetBudget > 0 ? Math.round((projectedExpense / targetBudget) * 100) : 100;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel} // Back button triggers cancellation
    >
      <StatusBar barStyle="light-content" />
      <View style={styles.overlay}>
        <View style={styles.centerContainer}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* ALERT ICON BADGE */}
            <View style={styles.iconContainer}>
              <View style={styles.iconOuterRing}>
                <View style={styles.iconInnerCircle}>
                  <Text style={styles.iconEmoji}>🚨</Text>
                </View>
              </View>
            </View>

            {/* BADGE CHIP */}
            <View style={styles.badgeChip}>
              <Text style={styles.badgeText}>PERINGATAN OVER-BUDGET ({percentageUsed}%)</Text>
            </View>

            {/* TITLE & SUBTITLE */}
            <Text style={styles.title}>Limit Anggaran Terlampaui!</Text>
            <Text style={styles.subtitle}>
              Mencatat pengeluaran ini akan melampaui batas anggaran bulanan kas keluarga yang telah ditetapkan.
            </Text>

            {/* FINANCIAL BREAKDOWN CARD */}
            <View
              style={[
                styles.detailsCard,
                { backgroundColor: themeColors.surface, borderColor: themeColors.border },
              ]}
            >
              <Text style={[styles.cardHeaderTitle, { color: themeColors.textSecondary }]}>
                RINCIAN KEUANGAN SIKLUS
              </Text>

              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: themeColors.textSecondary }]}>
                  Target Anggaran Bulanan
                </Text>
                <Text style={[styles.detailValue, { color: themeColors.text }]}>
                  {formatRupiah(targetBudget)}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: themeColors.textSecondary }]}>
                  Pengeluaran Saat Ini
                </Text>
                <Text style={[styles.detailValue, { color: themeColors.text }]}>
                  {formatRupiah(currentExpense)}
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={[styles.detailLabel, { color: themeColors.textSecondary }]}>
                  Nominal Transaksi Baru
                </Text>
                <Text style={[styles.detailValue, { color: Colors.light.danger }]}>
                  + {formatRupiah(newExpenseAmount)}
                </Text>
              </View>

              <View style={[styles.divider, { backgroundColor: themeColors.border }]} />

              <View style={styles.detailRow}>
                <Text style={[styles.detailLabelBold, { color: themeColors.text }]}>
                  Proyeksi Total Pengeluaran
                </Text>
                <Text style={[styles.detailValueBold, { color: themeColors.text }]}>
                  {formatRupiah(projectedExpense)}
                </Text>
              </View>

              {/* DEFICIT HIGHLIGHT PILL */}
              <View style={styles.deficitPill}>
                <Text style={styles.deficitLabel}>Defisit Melebihi Anggaran:</Text>
                <Text style={styles.deficitValue}>- {formatRupiah(projectedDeficit)}</Text>
              </View>

              {/* CYCLE INFORMATION */}
              <View style={styles.cycleNoticeBox}>
                <Text style={styles.cycleNoticeText}>
                  ℹ️ Masih ada <Text style={styles.cycleNoticeHighlight}>{daysRemaining} hari</Text> menuju tanggal
                  cut-off berikutnya (Tgl {cutoffDay}).
                </Text>
              </View>
            </View>

            {/* ACTION BUTTONS (DOUBLE CONFIRMATION) */}
            <View style={styles.actionContainer}>
              {/* CANCEL BUTTON (SAFE CHOICE) */}
              <TouchableOpacity
                style={styles.cancelButton}
                activeOpacity={0.8}
                onPress={onCancel}
                accessibilityRole="button"
                accessibilityLabel="Batalkan Transaksi"
              >
                <Text style={styles.cancelButtonText}>Batalkan Transaksi</Text>
              </TouchableOpacity>

              {/* OVERRIDE BUTTON (DOUBLE CONFIRMATION) */}
              <TouchableOpacity
                style={styles.overrideButton}
                activeOpacity={0.8}
                onPress={onConfirm}
                accessibilityRole="button"
                accessibilityLabel="Lanjutkan simpan transaksi over budget"
              >
                <Text style={styles.overrideButtonText}>
                  Lanjutkan (Saya Sadar Over-Budget)
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(127, 29, 29, 0.96)', // Semi-transparent red full-screen backdrop
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
  },
  centerContainer: {
    width: '100%',
    maxHeight: '92%',
  },
  scrollContent: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  iconContainer: {
    marginBottom: Spacing.sm,
  },
  iconOuterRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(254, 202, 202, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconInnerCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#DC2626',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  iconEmoji: {
    fontSize: 34,
  },
  badgeChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    color: 'rgba(254, 226, 226, 0.9)',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
  },
  detailsCard: {
    width: '100%',
    borderRadius: BorderRadius.card,
    padding: Spacing.md,
    borderWidth: 1,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  cardHeaderTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: Spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  detailLabel: {
    fontSize: 13,
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  divider: {
    height: 1,
    marginVertical: Spacing.xs,
  },
  detailLabelBold: {
    fontSize: 14,
    fontWeight: '700',
  },
  detailValueBold: {
    fontSize: 15,
    fontWeight: '800',
  },
  deficitPill: {
    marginTop: Spacing.sm,
    backgroundColor: '#FEE2E2',
    borderColor: '#F87171',
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  deficitLabel: {
    color: '#991B1B',
    fontSize: 13,
    fontWeight: '700',
  },
  deficitValue: {
    color: '#B91C1C',
    fontSize: 15,
    fontWeight: '800',
  },
  cycleNoticeBox: {
    marginTop: Spacing.sm,
    backgroundColor: 'rgba(107, 114, 128, 0.08)',
    borderRadius: BorderRadius.sm,
    padding: Spacing.sm,
  },
  cycleNoticeText: {
    color: '#4B5563',
    fontSize: 12,
    lineHeight: 17,
  },
  cycleNoticeHighlight: {
    fontWeight: '700',
    color: '#1F2937',
  },
  actionContainer: {
    width: '100%',
    marginTop: Spacing.md,
  },
  cancelButton: {
    width: '100%',
    minHeight: 48,
    borderRadius: BorderRadius.sm,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: Spacing.sm,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  cancelButtonText: {
    color: '#991B1B',
    fontSize: 15,
    fontWeight: '700',
  },
  overrideButton: {
    width: '100%',
    minHeight: 48,
    borderRadius: BorderRadius.sm,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.7)',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
  },
  overrideButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
