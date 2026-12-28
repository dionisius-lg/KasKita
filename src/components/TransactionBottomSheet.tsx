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
  Keyboard,
  Platform,
  Image,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../store/useAlertStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import { useTransactionModalStore } from '../store/useTransactionModalStore';
import { useAuthStore } from '../store/useAuthStore';
import { useSettingsStore, sortByCategoryOrder } from '../store/useSettingsStore';
import { database } from '../database';
import {
  seedInitialDatabase,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  createTransfer,
  getCategories,
  getWallets,
  getCycleTransactionSummary,
  resolveReminderForMonth,
} from '../database';
import { BudgetLimitBlockerModal, BudgetLimitDetails } from './BudgetLimitBlockerModal';
import { DatePickerModal } from './DatePickerModal';
import { ImagePreviewModal } from './ImagePreviewModal';
import { CategoryPickerModal } from './CategoryPickerModal';
import { validateReceiptImage } from '../services/photoService';
import { getCycleDateRange } from '../utils/budgetCalculator';
import { Colors, Spacing, BorderRadius } from '../theme';
import {
  CloseIcon,
  TrashIcon,
  ChevronUpIcon,
  ChevronDownIcon,
} from './Icons';
import { formatRupiah, parseRupiah, formatDateIndo } from '../utils';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const COLLAPSED_HEIGHT = Math.round(SCREEN_HEIGHT * 0.62);
const EXPANDED_HEIGHT = SCREEN_HEIGHT;

interface DefaultCategoryItem {
  id: string;
  name: string;
  type: 'expense' | 'income';
  groupName?: string;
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
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? Colors.dark : Colors.light;

  const { isOpen, isExpanded, initialParams, closeModal, setExpanded } =
    useTransactionModalStore();
  const isEditMode = !!initialParams?.editTransactionId;
  const { user } = useAuthStore();
  const { targetBudget, cutoffDay, categoryOrder, walletOrder } = useSettingsStore();

  // Fullscreen Warning Blocker Modal states
  const [showBlockerModal, setShowBlockerModal] = useState<boolean>(false);
  const [blockerDetails, setBlockerDetails] = useState<BudgetLimitDetails | null>(null);

  // Form states
  const [transactionType, setTransactionType] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [rawAmount, setRawAmount] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('cat-makan');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('w-bca');
  const [selectedDestinationWalletId, setSelectedDestinationWalletId] = useState<string>('w-cash');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [showDatePicker, setShowDatePicker] = useState<boolean>(false);
  const [note, setNote] = useState<string>('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [showImagePreview, setShowImagePreview] = useState<boolean>(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Available categories & wallets from local DB or fallbacks
  const [categories, setCategories] = useState<DefaultCategoryItem[]>(DEFAULT_EXPENSE_CATEGORIES);
  const [wallets, setWallets] = useState<DefaultWalletItem[]>(DEFAULT_WALLETS);

  // Animation values
  const animatedHeight = useRef(new Animated.Value(COLLAPSED_HEIGHT)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  // Horizontal chip scroll refs & layout caches for auto-centering selected wallets
  const walletScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const walletChipLayouts = useRef<Record<string, { x: number; width: number }>>({});
  const destWalletScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const destWalletChipLayouts = useRef<Record<string, { x: number; width: number }>>({});

  const scrollChipIntoView = (
    scrollRef: React.RefObject<React.ComponentRef<typeof ScrollView> | null>,
    layouts: Record<string, { x: number; width: number }>,
    id: string
  ) => {
    const layout = layouts[id];
    if (!layout || !scrollRef.current) return;
    const containerWidth = SCREEN_WIDTH - Spacing.lg * 2;
    const targetX = Math.max(0, layout.x - containerWidth / 2 + layout.width / 2);
    scrollRef.current.scrollTo({ x: targetX, animated: true });
  };

  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(() => {
      scrollChipIntoView(walletScrollRef, walletChipLayouts.current, selectedWalletId);
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, selectedWalletId, wallets]);

  useEffect(() => {
    if (!isOpen || transactionType !== 'transfer') return;
    const timer = setTimeout(() => {
      scrollChipIntoView(
        destWalletScrollRef,
        destWalletChipLayouts.current,
        selectedDestinationWalletId
      );
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, selectedDestinationWalletId, wallets, transactionType]);

  // Sync initial parameters when opened
  useEffect(() => {
    if (isOpen) {
      const type = initialParams?.type ?? 'expense';
      const initialCatId =
        initialParams?.categoryId ?? (type === 'expense' ? 'cat-makan' : 'cat-gaji');
      const initialWallet = initialParams?.walletId ?? 'w-bca';

      setTransactionType(type);
      setRawAmount(initialParams?.amount ? initialParams.amount.toString() : '');
      setSelectedCategoryId(initialCatId);
      setSelectedWalletId(initialWallet);
      setNote(initialParams?.note ?? '');
      setPhotoUri(initialParams?.imageUrl ?? null);
      setSelectedDate(initialParams?.date ?? new Date());
      setShowDatePicker(false);
      setShowImagePreview(false);
      setShowCategoryPicker(false);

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

      loadLocalData(type, initialCatId, initialWallet);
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

  const loadLocalData = async (
    targetType: 'expense' | 'income' | 'transfer' = transactionType,
    preferredCategoryId: string = selectedCategoryId,
    preferredWalletId: string = selectedWalletId
  ) => {
    try {
      if (database) {
        await seedInitialDatabase(database);
        const effectiveType = targetType === 'transfer' ? 'expense' : targetType;
        const dbCats = await getCategories(effectiveType, !isEditMode);
        if (dbCats && dbCats.length > 0) {
          const mapped: DefaultCategoryItem[] = sortByCategoryOrder(
            dbCats.map((c) => ({
              id: c.id,
              name: c.name,
              type: c.type,
              groupName: c.groupName,
              icon: CATEGORY_EMOJI_MAP[c.id] || (c.type === 'expense' ? '🛒' : '💰'),
            })),
            categoryOrder
          );
          setCategories(mapped);
          if (!mapped.some((c) => c.id === preferredCategoryId)) {
            setSelectedCategoryId(mapped[0].id);
          }
        } else {
          setCategories(
            sortByCategoryOrder(
              targetType === 'expense'
                ? DEFAULT_EXPENSE_CATEGORIES
                : DEFAULT_INCOME_CATEGORIES,
              categoryOrder
            )
          );
        }

        const dbWallets = await getWallets(!isEditMode);
        if (dbWallets && dbWallets.length > 0) {
          const mappedWallets = sortByCategoryOrder(
            dbWallets.map((w) => ({
              id: w.id,
              name: w.name,
              balance: w.currentBalance,
            })),
            walletOrder
          );
          setWallets(mappedWallets);
          if (!mappedWallets.some((w) => w.id === preferredWalletId)) {
            setSelectedWalletId(mappedWallets[0].id);
          }
        }
      }
    } catch {
      // Graceful fallback to default seed items
      setCategories(
        targetType === 'expense'
          ? DEFAULT_EXPENSE_CATEGORIES
          : DEFAULT_INCOME_CATEGORIES
      );
    }
  };

  // Switch category list based on type or custom order
  useEffect(() => {
    if (isOpen) {
      loadLocalData(transactionType, selectedCategoryId, selectedWalletId);
    }
  }, [transactionType, categoryOrder, walletOrder]);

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

  const handleTakePhoto = async () => {
    try {
      const res = await launchCamera({
        mediaType: 'photo',
        quality: 0.7,
        maxWidth: 1280,
        maxHeight: 1280,
        saveToPhotos: false,
      });
      const asset = res.assets?.[0];
      if (asset?.uri) {
        const validation = validateReceiptImage({
          uri: asset.uri,
          type: asset.type,
          fileName: asset.fileName,
        });
        if (!validation.valid) {
          Alert.alert(
            'Format File Tidak Valid',
            validation.error || 'Hanya file gambar yang diperbolehkan.'
          );
          return;
        }
        setPhotoUri(asset.uri);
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
        maxWidth: 1280,
        maxHeight: 1280,
        selectionLimit: 1,
      });
      const asset = res.assets?.[0];
      if (asset?.uri) {
        const validation = validateReceiptImage({
          uri: asset.uri,
          type: asset.type,
          fileName: asset.fileName,
        });
        if (!validation.valid) {
          Alert.alert(
            'Format File Tidak Valid',
            validation.error ||
              'Hanya file gambar (JPG, PNG, WEBP, HEIC) yang diperbolehkan.'
          );
          return;
        }
        setPhotoUri(asset.uri);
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
        if (isEditMode && initialParams?.editTransactionId) {
          await updateTransaction({
            id: initialParams.editTransactionId,
            walletId: selectedWalletId,
            categoryId: selectedCategoryId,
            amount: amountNum,
            date: selectedDate,
            note: note.trim() || undefined,
            imageUrl: photoUri || undefined,
          });
        } else if (transactionType === 'transfer') {
          await createTransfer({
            userId: user?.id || 'admin-local-id',
            fromWalletId: selectedWalletId,
            toWalletId: selectedDestinationWalletId,
            amount: amountNum,
            date: selectedDate,
            note: note.trim() || undefined,
          });
        } else {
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
      }

      const successLabel = isEditMode
        ? 'Perubahan transaksi'
        : transactionType === 'expense'
        ? 'Pengeluaran'
        : transactionType === 'income'
        ? 'Pemasukan'
        : 'Transfer saldo';
      Alert.alert(
        'Berhasil Disimpan',
        `${successLabel} ${formatRupiah(amountNum)} berhasil ${isEditMode ? 'diperbarui' : 'dicatat'}.`
      );

      handleClose();
    } catch (err) {
      console.error('Save transaction error:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat menyimpan transaksi.';
      Alert.alert('Gagal Menyimpan', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteInEditMode = () => {
    if (!initialParams?.editTransactionId) return;
    Alert.alert(
      'Hapus Transaksi?',
      'Yakin ingin menghapus catatan transaksi ini? Saldo dompet akan disesuaikan kembali.',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            setIsSubmitting(true);
            try {
              await deleteTransaction(initialParams.editTransactionId!);
              handleClose();
            } catch {
              Alert.alert('Gagal', 'Tidak dapat menghapus transaksi.');
            } finally {
              setIsSubmitting(false);
            }
          },
        },
      ]
    );
  };

  const handleSave = async () => {
    const amountNum = parseRupiah(rawAmount);
    if (!amountNum || amountNum <= 0) {
      Alert.alert('Nominal Tidak Valid', 'Mohon masukkan nominal transaksi lebih dari Rp 0.');
      return;
    }

    if (transactionType !== 'transfer' && !selectedCategoryId) {
      Alert.alert('Pilih Kategori', 'Silakan pilih kategori transaksi.');
      return;
    }

    if (!selectedWalletId) {
      Alert.alert('Pilih Dompet', 'Silakan pilih sumber dana/dompet.');
      return;
    }

    if (transactionType === 'transfer') {
      if (!selectedDestinationWalletId) {
        Alert.alert('Pilih Dompet Tujuan', 'Silakan pilih dompet tujuan transfer.');
        return;
      }
      if (selectedWalletId === selectedDestinationWalletId) {
        Alert.alert('Dompet Sama', 'Dompet asal dan dompet tujuan harus berbeda.');
        return;
      }
    }

    // Verify budget limit and trigger full-screen blocker when remaining <= 0
    if (transactionType === 'expense') {
      try {
        const cycle = getCycleDateRange(new Date(), cutoffDay);
        const summary = await getCycleTransactionSummary(cycle.startDate, cycle.endDate);
        const previousAmount = isEditMode ? initialParams?.amount ?? 0 : 0;
        const adjustedCurrentExpense = Math.max(0, summary.totalExpense - previousAmount);
        const remainingBudget = targetBudget - adjustedCurrentExpense;
        const projectedRemaining = remainingBudget - amountNum;

        if (projectedRemaining <= 0) {
          // Trigger Full-Screen Reddish Blocker Modal
          setBlockerDetails({
            targetBudget,
            currentExpense: adjustedCurrentExpense,
            newExpenseAmount: amountNum,
            projectedExpense: adjustedCurrentExpense + amountNum,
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
              paddingTop: isExpanded ? insets.top : 0,
              paddingBottom: Math.max(insets.bottom, Spacing.sm),
              borderTopLeftRadius: isExpanded ? 0 : BorderRadius.xl,
              borderTopRightRadius: isExpanded ? 0 : BorderRadius.xl,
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
                {isEditMode ? 'Edit Transaksi' : 'Tambah Transaksi'}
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

          {/* Sticky Type Switcher: always visible above ScrollView */}
          <View
            style={[
              styles.typeSwitcher,
              {
                backgroundColor: isDark ? '#0F172A' : '#F1F5F9',
                marginHorizontal: Spacing.lg,
              },
            ]}>
            <TouchableOpacity
              disabled={isEditMode}
              onPress={() => setTransactionType('expense')}
              activeOpacity={0.8}
              style={[
                styles.typeTab,
                isEditMode && transactionType !== 'expense' && { opacity: 0.45 },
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
                Pengeluaran
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={isEditMode}
              onPress={() => setTransactionType('income')}
              activeOpacity={0.8}
              style={[
                styles.typeTab,
                isEditMode && transactionType !== 'income' && { opacity: 0.45 },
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
                Pemasukan
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={isEditMode}
              onPress={() => {
                setTransactionType('transfer');
                const altWallet = wallets.find((w) => w.id !== selectedWalletId);
                if (altWallet && selectedDestinationWalletId === selectedWalletId) {
                  setSelectedDestinationWalletId(altWallet.id);
                }
              }}
              activeOpacity={0.8}
              style={[
                styles.typeTab,
                isEditMode && transactionType !== 'transfer' && { opacity: 0.45 },
                transactionType === 'transfer' && {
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
                      transactionType === 'transfer'
                        ? '#FFFFFF'
                        : theme.textSecondary,
                  },
                ]}>
                Transfer
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.scrollContent}
            contentContainerStyle={styles.scrollContainer}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">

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
                  autoFocus={!isEditMode}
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

            {/* Category dropdown selector - hidden for transfers */}
            {transactionType !== 'transfer' ? (
            <View style={styles.inputSection}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                KATEGORI {transactionType.toUpperCase()}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  Keyboard.dismiss();
                  setShowCategoryPicker(true);
                }}
                activeOpacity={0.75}
                style={[
                  styles.dateInputWrapper,
                  {
                    backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                    borderColor: theme.border,
                    marginTop: 6,
                  },
                ]}
                accessibilityLabel="Pilih Kategori">
                <Text
                  style={[styles.dateFormattedText, { color: theme.text }]}
                  numberOfLines={1}>
                  {categories.find((c) => c.id === selectedCategoryId)?.name || 'Pilih kategori...'}
                </Text>
                <ChevronDownIcon color={theme.textSecondary} size={18} />
              </TouchableOpacity>
            </View>
            ) : null}

            {/* Wallet / funding source selector */}
            <View style={styles.inputSection}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  {transactionType === 'transfer' ? 'DARI DOMPET' : 'SUMBER DANA / DOMPET'}
                </Text>
                <Text style={[styles.sectionHint, { color: theme.textSecondary }]}>
                  Saldo:{' '}
                  {formatRupiah(
                    wallets.find((w) => w.id === selectedWalletId)?.balance || 0
                  )}
                </Text>
              </View>
              <ScrollView
                ref={walletScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipsScroll}>
                {wallets.map((wallet) => {
                  const isSelected = selectedWalletId === wallet.id;
                  return (
                    <TouchableOpacity
                      key={wallet.id}
                      onPress={() => setSelectedWalletId(wallet.id)}
                      onLayout={(e) => {
                        const { x, width } = e.nativeEvent.layout;
                        walletChipLayouts.current[wallet.id] = { x, width };
                        if (isSelected && isOpen) {
                          scrollChipIntoView(walletScrollRef, walletChipLayouts.current, wallet.id);
                        }
                      }}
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

            {/* Destination wallet selector for transfers */}
            {transactionType === 'transfer' ? (
              <View style={styles.inputSection}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    KE DOMPET TUJUAN
                  </Text>
                  <Text style={[styles.sectionHint, { color: theme.textSecondary }]}>
                    Saldo:{' '}
                    {formatRupiah(
                      wallets.find((w) => w.id === selectedDestinationWalletId)?.balance || 0
                    )}
                  </Text>
                </View>
                <ScrollView
                  ref={destWalletScrollRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chipsScroll}>
                  {wallets.map((wallet) => {
                    const isSelected = selectedDestinationWalletId === wallet.id;
                    return (
                      <TouchableOpacity
                        key={`dest-${wallet.id}`}
                        onPress={() => setSelectedDestinationWalletId(wallet.id)}
                        onLayout={(e) => {
                          const { x, width } = e.nativeEvent.layout;
                          destWalletChipLayouts.current[wallet.id] = { x, width };
                          if (isSelected && isOpen && transactionType === 'transfer') {
                            scrollChipIntoView(
                              destWalletScrollRef,
                              destWalletChipLayouts.current,
                              wallet.id
                            );
                          }
                        }}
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
            ) : null}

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
                  <Text style={[styles.expandPromptText, { color: theme.text }]}>
                    Tambah tanggal, catatan & foto
                  </Text>
                </View>
                <ChevronUpIcon color={theme.primary} size={18} />
              </TouchableOpacity>
            ) : null}

            {/* Expanded section (date, note, receipt photo) */}
            {isExpanded ? (
              <View style={styles.expandedSectionContainer}>
                {/* Transaction date (DatePicker, defaults to today) */}
                <View style={styles.inputSection}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                    TANGGAL TRANSAKSI
                  </Text>
                  <TouchableOpacity
                    onPress={() => setShowDatePicker(true)}
                    activeOpacity={0.7}
                    style={[
                      styles.dateInputWrapper,
                      { backgroundColor: isDark ? '#0F172A' : '#F8FAFC', borderColor: theme.border },
                    ]}>
                    <Text style={[styles.dateFormattedText, { color: theme.text }]}>
                      {formatDateIndo(selectedDate)}
                    </Text>
                    <Text style={[styles.dateChangeText, { color: theme.primary }]}>
                      Ubah
                    </Text>
                  </TouchableOpacity>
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
                      <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={() => setShowImagePreview(true)}
                        style={styles.photoPreviewTouchable}
                        accessibilityLabel="Perbesar Foto Struk">
                        <Image source={{ uri: photoUri }} style={styles.photoPreview} />
                        <View style={styles.previewHintBadge}>
                          <Text style={styles.previewHintText}>Ketuk untuk perbesar</Text>
                        </View>
                      </TouchableOpacity>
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
                        <Text style={[styles.photoActionText, { color: theme.text }]}>
                          Kamera
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={handlePickGallery}
                        activeOpacity={0.8}
                        style={[
                          styles.photoActionButton,
                          { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', borderColor: theme.border },
                        ]}>
                        <Text style={[styles.photoActionText, { color: theme.text }]}>
                          Galeri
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
                    : isEditMode
                    ? 'Simpan Perubahan'
                    : transactionType === 'expense'
                    ? 'Simpan Pengeluaran'
                    : transactionType === 'income'
                    ? 'Simpan Pemasukan'
                    : 'Simpan Transfer'}
                </Text>
              </TouchableOpacity>

              {isEditMode ? (
                <TouchableOpacity
                  onPress={handleDeleteInEditMode}
                  disabled={isSubmitting}
                  activeOpacity={0.75}
                  style={styles.deleteInEditButton}>
                  <Text style={[styles.deleteInEditText, { color: theme.danger }]}>
                    Hapus Transaksi
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </ScrollView>
        </Animated.View>

        <CategoryPickerModal
          visible={showCategoryPicker}
          categories={categories}
          selectedCategoryId={selectedCategoryId}
          accentColor={transactionType === 'expense' ? theme.danger : theme.primary}
          title={`Pilih Kategori ${transactionType === 'expense' ? 'Pengeluaran' : 'Pemasukan'}`}
          onSelect={setSelectedCategoryId}
          onClose={() => setShowCategoryPicker(false)}
        />
      </KeyboardAvoidingView>

      {/* Full-screen in-app budget limit blocker modal (100% limit) */}
      <BudgetLimitBlockerModal
        visible={showBlockerModal}
        details={blockerDetails}
        onConfirm={handleConfirmOverBudget}
        onCancel={handleCancelOverBudget}
      />

      <DatePickerModal
        visible={showDatePicker}
        value={selectedDate}
        onSelect={setSelectedDate}
        onClose={() => setShowDatePicker(false)}
      />

      <ImagePreviewModal
        visible={showImagePreview}
        imageUri={photoUri}
        title={note.trim() || 'Lampiran Struk'}
        onClose={() => setShowImagePreview(false)}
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
    justifyContent: 'space-between',
    gap: 8,
  },
  dateFormattedText: {
    fontSize: 14,
    fontWeight: '600',
  },
  dateChangeText: {
    fontSize: 13,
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
  photoPreviewTouchable: {
    width: '100%',
    height: '100%',
  },
  photoPreview: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  previewHintBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  previewHintText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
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
  deleteInEditButton: {
    marginTop: Spacing.sm,
    paddingVertical: 10,
    alignItems: 'center',
  },
  deleteInEditText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
