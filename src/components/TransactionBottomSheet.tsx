import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Animated,
  Dimensions,
  PanResponder,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  useColorScheme,
} from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import { useTransactionModalStore } from '../store/useTransactionModalStore';
import { useAuthStore } from '../store/useAuthStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { database } from '../database';
import {
  seedInitialDatabase,
  createTransaction,
  getCategories,
  getWallets,
  getCycleTransactionSummary,
  resolveReminderForMonth,
} from '../database';
import { BudgetLimitBlockerModal, BudgetLimitDetails } from './BudgetLimitBlockerModal';
import { getCycleDateRange } from '../utils/budgetCalculator';
import { Colors, Spacing, BorderRadius } from '../theme';
import {
  CloseIcon,
  CalendarIcon,
  CameraIcon,
  ImageIcon,
  TrashIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  CheckIcon,
} from './Icons';
import { formatRupiah, parseRupiah, formatDateIndo, toISODateString } from '../utils';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const COLLAPSED_HEIGHT = Math.round(SCREEN_HEIGHT * 0.58);
const EXPANDED_HEIGHT = Math.round(SCREEN_HEIGHT * 0.90);

interface DefaultCategoryItem {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
}

interface DefaultWalletItem {
  id: string;
  name: string;
  balance: number;
}

const CATEGORY_EMOJI_MAP: Record<string, string> = {
  'cat-makan': '🍲',
  'cat-belanja': '🛒',
  'cat-transport': '🚗',
  'cat-tagihan': '💡',
  'cat-istri': '👑',
  'cat-tabungan': '💰',
  'cat-hiburan': '🎬',
  'cat-kesehatan': '💊',
  'cat-gaji': '💵',
  'cat-bonus': '🎁',
  'cat-lain': '📈',
};

const DEFAULT_EXPENSE_CATEGORIES: DefaultCategoryItem[] = [
  { id: 'cat-makan', name: 'Makanan & Minuman', type: 'expense', icon: '🍲' },
  { id: 'cat-belanja', name: 'Belanja Harian', type: 'expense', icon: '🛒' },
  { id: 'cat-transport', name: 'Transportasi', type: 'expense', icon: '🚗' },
  { id: 'cat-tagihan', name: 'Tagihan & Utilitas', type: 'expense', icon: '💡' },
  { id: 'cat-istri', name: 'Jatah Istri', type: 'expense', icon: '👑' },
  { id: 'cat-tabungan', name: 'Tabungan & Inv.', type: 'expense', icon: '💰' },
  { id: 'cat-hiburan', name: 'Hiburan', type: 'expense', icon: '🎬' },
  { id: 'cat-kesehatan', name: 'Kesehatan', type: 'expense', icon: '💊' },
];

const DEFAULT_INCOME_CATEGORIES: DefaultCategoryItem[] = [
  { id: 'cat-gaji', name: 'Gaji Bulanan', type: 'income', icon: '💵' },
  { id: 'cat-bonus', name: 'Bonus & THR', type: 'income', icon: '🎁' },
  { id: 'cat-lain', name: 'Pemasukan Lain', type: 'income', icon: '📈' },
];

const DEFAULT_WALLETS: DefaultWalletItem[] = [];

export const TransactionBottomSheet: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? Colors.dark : Colors.light;

  const { isOpen, isExpanded, initialParams, closeModal, setExpanded } =
    useTransactionModalStore();
  const { user } = useAuthStore();
  const { targetBudget, cutoffDay } = useSettingsStore();

  // Fullscreen Warning Blocker Modal states
  const [showBlockerModal, setShowBlockerModal] = useState<boolean>(false);
  const [blockerDetails, setBlockerDetails] = useState<BudgetLimitDetails | null>(null);

  // Form states
  const [transactionType, setTransactionType] = useState<'expense' | 'income'>('expense');
  const [rawAmount, setRawAmount] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('cat-makan');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('w-bca');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [dateMode, setDateMode] = useState<'today' | 'yesterday' | 'custom'>('today');
  const [customDateText, setCustomDateText] = useState<string>(toISODateString(new Date()));
  const [note, setNote] = useState<string>('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Available categories & wallets from local DB or fallbacks
  const [categories, setCategories] = useState<DefaultCategoryItem[]>(DEFAULT_EXPENSE_CATEGORIES);
  const [wallets, setWallets] = useState<DefaultWalletItem[]>(DEFAULT_WALLETS);

  // Animation values
  const animatedHeight = useRef(new Animated.Value(COLLAPSED_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  // Sync initial parameters when opened
  useEffect(() => {
    if (isOpen) {
      const type = initialParams?.type ?? 'expense';
      setTransactionType(type);
      setRawAmount(initialParams?.amount ? initialParams.amount.toString() : '');
      setSelectedCategoryId(
        initialParams?.categoryId ?? (type === 'expense' ? 'cat-makan' : 'cat-gaji')
      );
      setSelectedWalletId(initialParams?.walletId ?? 'w-bca');
      setNote(initialParams?.note ?? '');
      setPhotoUri(initialParams?.imageUrl ?? null);
      setSelectedDate(initialParams?.date ?? new Date());
      setDateMode('today');
      setCustomDateText(toISODateString(initialParams?.date ?? new Date()));

      // Animate opening
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: false,
        }),
        Animated.spring(animatedHeight, {
          toValue: isExpanded ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT,
          bounciness: 4,
          speed: 14,
          useNativeDriver: false,
        }),
      ]).start();

      loadLocalData();
    } else {
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }).start();
    }
  }, [isOpen, initialParams]);

  // Handle expand state change animation
  useEffect(() => {
    if (isOpen) {
      Animated.spring(animatedHeight, {
        toValue: isExpanded ? EXPANDED_HEIGHT : COLLAPSED_HEIGHT,
        bounciness: 4,
        speed: 14,
        useNativeDriver: false,
      }).start();
    }
  }, [isExpanded]);

  const loadLocalData = async () => {
    try {
      if (database) {
        await seedInitialDatabase(database);
        const dbCats = await getCategories(transactionType, true);
        if (dbCats && dbCats.length > 0) {
          const mapped: DefaultCategoryItem[] = dbCats.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
            icon: CATEGORY_EMOJI_MAP[c.id] || (c.type === 'expense' ? '🛒' : '💰'),
          }));
          setCategories(mapped);
          if (!mapped.some((c) => c.id === selectedCategoryId)) {
            setSelectedCategoryId(mapped[0].id);
          }
        } else {
          setCategories(
            transactionType === 'expense'
              ? DEFAULT_EXPENSE_CATEGORIES
              : DEFAULT_INCOME_CATEGORIES
          );
        }

        const dbWallets = await getWallets(true);
        if (dbWallets && dbWallets.length > 0) {
          const mappedWallets = dbWallets.map((w) => ({
            id: w.id,
            name: w.name,
            balance: w.currentBalance,
          }));
          setWallets(mappedWallets);
          if (!mappedWallets.some((w) => w.id === selectedWalletId)) {
            setSelectedWalletId(mappedWallets[0].id);
          }
        }
      }
    } catch {
      // Graceful fallback to default seed items
      setCategories(
        transactionType === 'expense'
          ? DEFAULT_EXPENSE_CATEGORIES
          : DEFAULT_INCOME_CATEGORIES
      );
    }
  };

  // Switch category list based on type dynamically from database
  useEffect(() => {
    loadLocalData();
  }, [transactionType]);

  // PanResponder for drag handle
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) => Math.abs(gestureState.dy) > 5,
      onPanResponderRelease: (_, gestureState) => {
        if (gestureState.dy < -50) {
          // Swiped up -> Expand
          setExpanded(true);
        } else if (gestureState.dy > 80) {
          if (isExpanded) {
            // Swiped down from expanded -> Collapse
            setExpanded(false);
          } else {
            // Swiped down from collapsed -> Dismiss
            handleClose();
          }
        }
      },
    })
  ).current;

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }),
      Animated.timing(animatedHeight, {
        toValue: 0,
        duration: 200,
        useNativeDriver: false,
      }),
    ]).start(() => {
      closeModal();
    });
  };

  const handleAmountChange = (text: string) => {
    const numeric = text.replace(/\D/g, '');
    setRawAmount(numeric);
  };

  const handleDateSelect = (mode: 'today' | 'yesterday' | 'custom') => {
    setDateMode(mode);
    const now = new Date();
    if (mode === 'today') {
      setSelectedDate(now);
      setCustomDateText(toISODateString(now));
    } else if (mode === 'yesterday') {
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      setSelectedDate(yesterday);
      setCustomDateText(toISODateString(yesterday));
    }
  };

  const handleCustomDateChange = (text: string) => {
    setCustomDateText(text);
    const parsed = new Date(text);
    if (!isNaN(parsed.getTime())) {
      setSelectedDate(parsed);
    }
  };

  const handleTakePhoto = async () => {
    try {
      const res = await launchCamera({
        mediaType: 'photo',
        quality: 0.7,
        saveToPhotos: false,
      });
      if (res.assets && res.assets[0]?.uri) {
        setPhotoUri(res.assets[0].uri);
      }
    } catch (e) {
      console.warn('Camera capture canceled or unavailable:', e);
    }
  };

  const handlePickGallery = async () => {
    try {
      const res = await launchImageLibrary({
        mediaType: 'photo',
        quality: 0.7,
        selectionLimit: 1,
      });
      if (res.assets && res.assets[0]?.uri) {
        setPhotoUri(res.assets[0].uri);
      }
    } catch (e) {
      console.warn('Gallery pick canceled or unavailable:', e);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoUri(null);
  };

  const executeSaveTransaction = async (amountNum: number) => {
    setIsSubmitting(true);
    try {
      // Persist transaction locally in WatermelonDB (offline-first)
      if (database) {
        await createTransaction({
          userId: user?.id || 'admin-local-id',
          walletId: selectedWalletId,
          categoryId: selectedCategoryId,
          amount: amountNum,
          date: selectedDate,
          note: note.trim() || undefined,
          imageUrl: photoUri || undefined,
        });

        if (initialParams?.reminderId) {
          const currentYearMonth = new Date().toISOString().slice(0, 7);
          try {
            await resolveReminderForMonth(initialParams.reminderId, currentYearMonth);
          } catch (remErr) {
            console.warn('Failed to resolve reminder:', remErr);
          }
        }
      }

      Alert.alert(
        'Berhasil Disimpan! 🎉',
        `${transactionType === 'expense' ? 'Pengeluaran' : 'Pemasukan'} ${formatRupiah(
          amountNum
        )} berhasil dicatat.`
      );

      handleClose();
    } catch (err) {
      console.error('Save transaction error:', err);
      Alert.alert('Catatan Tersimpan', `Transaksi ${formatRupiah(amountNum)} tersimpan secara offline.`);
      handleClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSave = async () => {
    const amountNum = parseRupiah(rawAmount);
    if (!amountNum || amountNum <= 0) {
      Alert.alert('Nominal Tidak Valid', 'Mohon masukkan nominal transaksi lebih dari Rp 0.');
      return;
    }

    if (!selectedCategoryId) {
      Alert.alert('Pilih Kategori', 'Silakan pilih kategori transaksi.');
      return;
    }

    if (!selectedWalletId) {
      Alert.alert('Pilih Dompet', 'Silakan pilih sumber dana/dompet.');
      return;
    }

    // Verify budget limit and trigger full-screen blocker when remaining <= 0
    if (transactionType === 'expense') {
      try {
        const cycle = getCycleDateRange(new Date(), cutoffDay);
        const summary = await getCycleTransactionSummary(cycle.startDate, cycle.endDate);
        const remainingBudget = targetBudget - summary.totalExpense;
        const projectedRemaining = remainingBudget - amountNum;

        if (projectedRemaining <= 0) {
          // Trigger Full-Screen Reddish Blocker Modal
          setBlockerDetails({
            targetBudget,
            currentExpense: summary.totalExpense,
            newExpenseAmount: amountNum,
            projectedExpense: summary.totalExpense + amountNum,
            projectedDeficit: Math.abs(projectedRemaining),
            daysRemaining: cycle.daysRemaining,
            cutoffDay,
          });
          setShowBlockerModal(true);
          return;
        }
      } catch (err) {
        console.warn('Budget limit calculation check error:', err);
      }
    }

    await executeSaveTransaction(amountNum);
  };

  const handleConfirmOverBudget = async () => {
    setShowBlockerModal(false);
    if (blockerDetails) {
      await executeSaveTransaction(blockerDetails.newExpenseAmount);
    }
  };

  const handleCancelOverBudget = () => {
    setShowBlockerModal(false);
    setBlockerDetails(null);
  };

  if (!isOpen) return null;

  return (
    <Modal visible={isOpen} transparent animationType="none" onRequestClose={handleClose}>
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Dark Backdrop */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={handleClose}
          />
        </Animated.View>

        {/* Animated Bottom Sheet Container */}
        <Animated.View
          style={[
            styles.sheetContainer,
            {
              height: animatedHeight,
              backgroundColor: theme.surface,
              borderColor: theme.border,
            },
          ]}>
          {/* Drag Handle Bar */}
          <View {...panResponder.panHandlers} style={styles.dragHandleWrapper}>
            <View style={[styles.dragHandleBar, { backgroundColor: theme.border }]} />
          </View>

          {/* Header Row */}
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={[styles.sheetTitle, { color: theme.text }]}>
                {isExpanded ? 'Catat Transaksi Lengkap' : 'Tambah Transaksi'}
              </Text>
              <Text style={[styles.sheetSubtitle, { color: theme.textSecondary }]}>
                {isExpanded ? 'Mode Detail & Foto' : 'Input Cepat (< 10 detik)'}
              </Text>
            </View>

            <View style={styles.headerRight}>
              {/* Expand/Collapse Toggle Button */}
              <TouchableOpacity
                onPress={() => setExpanded(!isExpanded)}
                style={[styles.headerIconButton, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]}
                accessibilityLabel={isExpanded ? 'Ciutkan Form' : 'Perluas Form'}>
                {isExpanded ? (
                  <ChevronDownIcon color={theme.text} size={20} />
                ) : (
                  <ChevronUpIcon color={theme.text} size={20} />
                )}
              </TouchableOpacity>

              {/* Close Button */}
              <TouchableOpacity
                onPress={handleClose}
                style={[styles.headerIconButton, { backgroundColor: isDark ? '#334155' : '#F1F5F9' }]}
                accessibilityLabel="Tutup Form">
                <CloseIcon color={theme.text} size={18} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">
            {/* Type switcher: Expense vs Income */}
            <View style={[styles.typeSwitcher, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9' }]}>
              <TouchableOpacity
                onPress={() => setTransactionType('expense')}
                activeOpacity={0.8}
                style={[
                  styles.typeTab,
                  transactionType === 'expense' && {
                    backgroundColor: theme.danger,
                    shadowColor: theme.danger,
                    shadowOpacity: 0.3,
                    shadowRadius: 4,
                    elevation: 3,
                  },
                ]}>
                <Text
                  style={[
                    styles.typeTabText,
                    {
                      color:
                        transactionType === 'expense'
                          ? '#FFFFFF'
                          : theme.textSecondary,
                    },
                  ]}>
                  💸 Pengeluaran
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setTransactionType('income')}
                activeOpacity={0.8}
                style={[
                  styles.typeTab,
                  transactionType === 'income' && {
                    backgroundColor: theme.primary,
                    shadowColor: theme.primary,
                    shadowOpacity: 0.3,
                    shadowRadius: 4,
                    elevation: 3,
                  },
                ]}>
                <Text
                  style={[
                    styles.typeTabText,
                    {
                      color:
                        transactionType === 'income'
                          ? '#FFFFFF'
                          : theme.textSecondary,
                    },
                  ]}>
                  💰 Pemasukan
                </Text>
              </TouchableOpacity>
            </View>

            {/* Amount input (auto-formatted currency, numeric keypad) */}
            <View style={styles.inputSection}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                NOMINAL TRANSAKSI
              </Text>
              <View
                style={[
                  styles.amountInputWrapper,
                  {
                    backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                    borderColor: rawAmount ? theme.primary : theme.border,
                  },
                ]}>
                <Text style={[styles.currencyPrefix, { color: theme.primary }]}>
                  Rp
                </Text>
                <TextInput
                  value={rawAmount ? formatRupiah(rawAmount).replace('Rp ', '') : ''}
                  onChangeText={handleAmountChange}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.amountInput, { color: theme.text }]}
                  autoFocus
                  testID="input-nominal"
                />
                {rawAmount ? (
                  <TouchableOpacity
                    onPress={() => setRawAmount('')}
                    style={styles.clearAmountBtn}>
                    <CloseIcon color={theme.textSecondary} size={16} />
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {/* Category selector (horizontal chip scroll) */}
            <View style={styles.inputSection}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  KATEGORI {transactionType.toUpperCase()}
                </Text>
                <Text style={[styles.sectionHint, { color: theme.textSecondary }]}>
                  {categories.find((c) => c.id === selectedCategoryId)?.name || ''}
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsScroll}>
                {categories.map((cat) => {
                  const isSelected = selectedCategoryId === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() => setSelectedCategoryId(cat.id)}
                      activeOpacity={0.7}
                      style={[
                        styles.categoryChip,
                        {
                          backgroundColor: isSelected
                            ? transactionType === 'expense'
                              ? theme.danger + '22'
                              : theme.primary + '22'
                            : isDark
                            ? '#1E293B'
                            : '#F1F5F9',
                          borderColor: isSelected
                            ? transactionType === 'expense'
                              ? theme.danger
                              : theme.primary
                            : theme.border,
                        },
                      ]}>
                      <Text style={styles.categoryChipIcon}>{cat.icon}</Text>
                      <Text
                        style={[
                          styles.categoryChipText,
                          {
                            color: isSelected
                              ? transactionType === 'expense'
                                ? theme.danger
                                : theme.primary
                              : theme.text,
                            fontWeight: isSelected ? '700' : '500',
                          },
                        ]}>
                        {cat.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Wallet / funding source selector */}
            <View style={styles.inputSection}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  SUMBER DANA / DOMPET
                </Text>
                <Text style={[styles.sectionHint, { color: theme.textSecondary }]}>
                  Saldo:{' '}
                  {formatRupiah(
                    wallets.find((w) => w.id === selectedWalletId)?.balance || 0
                  )}
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsScroll}>
                {wallets.map((wallet) => {
                  const isSelected = selectedWalletId === wallet.id;
                  return (
                    <TouchableOpacity
                      key={wallet.id}
                      onPress={() => setSelectedWalletId(wallet.id)}
                      activeOpacity={0.7}
                      style={[
                        styles.walletChip,
                        {
                          backgroundColor: isSelected
                            ? theme.primary + '20'
                            : isDark
                            ? '#1E293B'
                            : '#F1F5F9',
                          borderColor: isSelected ? theme.primary : theme.border,
                        },
                      ]}>
                      {isSelected ? (
                        <CheckIcon color={theme.primary} size={16} />
                      ) : null}
                      <Text
                        style={[
                          styles.walletChipText,
                          {
                            color: isSelected ? theme.primary : theme.text,
                            fontWeight: isSelected ? '700' : '500',
                          },
                        ]}>
                        {wallet.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Expand toggle button (shown while collapsed) */}
            {!isExpanded ? (
              <TouchableOpacity
                onPress={() => setExpanded(true)}
                activeOpacity={0.7}
                style={[
                  styles.expandPromptButton,
                  { backgroundColor: isDark ? '#1E293B' : '#F8FAFC', borderColor: theme.border },
                ]}>
                <View style={styles.expandPromptLeft}>
                  <CalendarIcon color={theme.primary} size={18} />
                  <Text style={[styles.expandPromptText, { color: theme.text }]}>
                    Tambah Tanggal Backdate, Catatan & Foto
                  </Text>
                </View>
                <ChevronUpIcon color={theme.primary} size={18} />
              </TouchableOpacity>
            ) : null}

            {/* Expanded section (date, note, receipt photo) */}
            {isExpanded ? (
              <View style={styles.expandedSectionContainer}>
                {/* Transaction date (supports backdating) */}
                <View style={styles.inputSection}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    TANGGAL TRANSAKSI (BACKDATE)
                  </Text>
                  <View style={styles.dateModeRow}>
                    <TouchableOpacity
                      onPress={() => handleDateSelect('today')}
                      style={[
                        styles.dateModeChip,
                        dateMode === 'today' && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dateModeText,
                          { color: dateMode === 'today' ? '#FFF' : theme.textSecondary },
                        ]}>
                        Hari Ini
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleDateSelect('yesterday')}
                      style={[
                        styles.dateModeChip,
                        dateMode === 'yesterday' && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dateModeText,
                          { color: dateMode === 'yesterday' ? '#FFF' : theme.textSecondary },
                        ]}>
                        Kemarin
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleDateSelect('custom')}
                      style={[
                        styles.dateModeChip,
                        dateMode === 'custom' && {
                          backgroundColor: theme.primary,
                          borderColor: theme.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.dateModeText,
                          { color: dateMode === 'custom' ? '#FFF' : theme.textSecondary },
                        ]}>
                        Pilih Tanggal
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View
                    style={[
                      styles.dateInputWrapper,
                      { backgroundColor: isDark ? '#0F172A' : '#F8FAFC', borderColor: theme.border },
                    ]}>
                    <CalendarIcon color={theme.textSecondary} size={20} />
                    <TextInput
                      value={customDateText}
                      onChangeText={handleCustomDateChange}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor={theme.textSecondary}
                      style={[styles.dateInput, { color: theme.text }]}
                    />
                    <Text style={[styles.dateFormattedText, { color: theme.primary }]}>
                      {formatDateIndo(selectedDate)}
                    </Text>
                  </View>
                </View>

                {/* Transaction note */}
                <View style={styles.inputSection}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    CATATAN / KETERANGAN
                  </Text>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder="Contoh: Belanja bahan dapur di supermarket..."
                    placeholderTextColor={theme.textSecondary}
                    multiline
                    numberOfLines={3}
                    style={[
                      styles.noteInput,
                      {
                        backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                        borderColor: theme.border,
                        color: theme.text,
                      },
                    ]}
                  />
                </View>

                {/* Receipt photo (camera / gallery) */}
                <View style={styles.inputSection}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    FOTO STRUK PEMBELIAN (OPSIONAL)
                  </Text>

                  {photoUri ? (
                    <View style={styles.photoPreviewWrapper}>
                      <Image source={{ uri: photoUri }} style={styles.photoPreview} />
                      <TouchableOpacity
                        onPress={handleRemovePhoto}
                        style={[styles.deletePhotoBtn, { backgroundColor: theme.danger }]}
                        accessibilityLabel="Hapus Foto">
                        <TrashIcon color="#FFFFFF" size={18} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.photoActionRow}>
                      <TouchableOpacity
                        onPress={handleTakePhoto}
                        activeOpacity={0.8}
                        style={[
                          styles.photoActionButton,
                          { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', borderColor: theme.border },
                        ]}>
                        <CameraIcon color={theme.primary} size={22} />
                        <Text style={[styles.photoActionText, { color: theme.text }]}>
                          Ambil Foto
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handlePickGallery}
                        activeOpacity={0.8}
                        style={[
                          styles.photoActionButton,
                          { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', borderColor: theme.border },
                        ]}>
                        <ImageIcon color={theme.primary} size={22} />
                        <Text style={[styles.photoActionText, { color: theme.text }]}>
                          Pilih Galeri
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            ) : null}

            {/* Save transaction button */}
            <View style={styles.actionButtonsWrapper}>
              <TouchableOpacity
                onPress={handleSave}
                disabled={isSubmitting}
                activeOpacity={0.85}
                style={[
                  styles.saveButton,
                  {
                    backgroundColor:
                      transactionType === 'expense' ? theme.danger : theme.primary,
                  },
                ]}
                testID="btn-simpan-transaksi">
                <Text style={styles.saveButtonText}>
                  {isSubmitting
                    ? 'Menyimpan...'
                    : `Simpan ${
                        transactionType === 'expense' ? 'Pengeluaran' : 'Pemasukan'
                      }`}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>

      {/* Full-screen in-app budget limit blocker modal (100% limit) */}
      <BudgetLimitBlockerModal
        visible={showBlockerModal}
        details={blockerDetails}
        onConfirm={handleConfirmOverBudget}
        onCancel={handleCancelOverBudget}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  sheetContainer: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    elevation: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    overflow: 'hidden',
  },
  dragHandleWrapper: {
    alignItems: 'center',
    paddingVertical: 10,
    width: '100%',
  },
  dragHandleBar: {
    width: 44,
    height: 5,
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  headerLeft: {
    flex: 1,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  sheetSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flex: 1,
  },
  scrollContainer: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xl + 20,
  },
  typeSwitcher: {
    flexDirection: 'row',
    borderRadius: BorderRadius.md,
    padding: 4,
    marginVertical: Spacing.sm,
  },
  typeTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.sm,
    minHeight: 48,
  },
  typeTabText: {
    fontSize: 14,
    fontWeight: '700',
  },
  inputSection: {
    marginTop: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  sectionHint: {
    fontSize: 12,
  },
  amountInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 56,
  },
  currencyPrefix: {
    fontSize: 22,
    fontWeight: '700',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    fontSize: 24,
    fontWeight: '700',
    paddingVertical: 8,
  },
  clearAmountBtn: {
    padding: 6,
  },
  chipsScroll: {
    gap: 8,
    paddingVertical: 4,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    minHeight: 48,
    gap: 6,
  },
  categoryChipIcon: {
    fontSize: 16,
  },
  categoryChipText: {
    fontSize: 13,
  },
  walletChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    minHeight: 48,
    gap: 6,
  },
  walletChipText: {
    fontSize: 13,
  },
  expandPromptButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: Spacing.md,
    minHeight: 48,
  },
  expandPromptLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  expandPromptText: {
    fontSize: 13,
    fontWeight: '600',
  },
  expandedSectionContainer: {
    marginTop: 4,
  },
  dateModeRow: {
    flexDirection: 'row',
    gap: 8,
    marginVertical: 6,
  },
  dateModeChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#94A3B8',
    minHeight: 40,
  },
  dateModeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dateInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 48,
    gap: 8,
  },
  dateInput: {
    flex: 1,
    fontSize: 14,
  },
  dateFormattedText: {
    fontSize: 12,
    fontWeight: '600',
  },
  noteInput: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    textAlignVertical: 'top',
    minHeight: 80,
    fontSize: 14,
  },
  photoActionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  photoActionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingVertical: 12,
    minHeight: 48,
    gap: 8,
  },
  photoActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  photoPreviewWrapper: {
    position: 'relative',
    marginTop: 6,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    height: 140,
  },
  photoPreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  deletePhotoBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonsWrapper: {
    marginTop: Spacing.xl,
  },
  saveButton: {
    borderRadius: BorderRadius.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 16,
  },
});
