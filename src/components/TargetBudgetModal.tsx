import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../store/useAlertStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius } from '../theme';
import { useSettingsStore } from '../store/useSettingsStore';
import { formatRupiah } from '../utils';

interface TargetBudgetModalProps {
  visible: boolean;
  onClose: () => void;
}

const PRESETS = [5000000, 7500000, 10000000, 15000000, 20000000];

export const TargetBudgetModal: React.FC<TargetBudgetModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { targetBudget, setTargetBudget } = useSettingsStore();
  const [amountStr, setAmountStr] = useState(targetBudget.toString());

  const currentNumeric = parseInt(amountStr.replace(/[^0-9]/g, ''), 10) || 0;
  const estimatedDaily = Math.round(currentNumeric / 30);

  const handleSave = () => {
    if (currentNumeric <= 0) {
      Alert.alert('Validasi', 'Target anggaran harus lebih besar dari Rp 0.');
      return;
    }
    setTargetBudget(currentNumeric);
    Alert.alert(
      'Target Anggaran Disimpan',
      `Target pengeluaran bulanan keluarga telah diatur menjadi ${formatRupiah(currentNumeric)} (Estimasi ${formatRupiah(estimatedDaily)} / hari).`
    );
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              paddingBottom: insets.bottom > 0 ? insets.bottom : Spacing.md,
            },
          ]}>
          <Text style={[styles.title, { color: themeColors.text }]}>
            Atur Target Anggaran Bulanan
          </Text>
          <Text style={[styles.subtitle, { color: themeColors.textSecondary }]}>
            Tentukan plafon pengeluaran maksimal keluarga per siklus bulanan:
          </Text>

          {/* Amount Display / Input */}
          <View
            style={[
              styles.inputBox,
              {
                backgroundColor: isDark ? '#1F2937' : '#F9FAFB',
                borderColor: themeColors.primary,
              },
            ]}>
            <Text style={[styles.rpPrefix, { color: themeColors.primary }]}>Rp</Text>
            <TextInput
              style={[styles.input, { color: themeColors.text }]}
              keyboardType="numeric"
              value={amountStr}
              onChangeText={(txt) => setAmountStr(txt.replace(/[^0-9]/g, ''))}
              placeholder="10000000"
              placeholderTextColor={themeColors.textSecondary}
            />
          </View>

          <Text style={[styles.previewFormatted, { color: themeColors.primary }]}>
            {formatRupiah(currentNumeric)}
          </Text>

          {/* Preset Chips */}
          <Text style={[styles.presetsTitle, { color: themeColors.textSecondary }]}>
            Pilihan Nominal Cepat:
          </Text>
          <View style={styles.presetsGrid}>
            {PRESETS.map((p) => (
              <TouchableOpacity
                key={p}
                style={[
                  styles.presetChip,
                  {
                    backgroundColor:
                      currentNumeric === p
                        ? themeColors.primary
                        : isDark
                        ? '#374151'
                        : '#E5E7EB',
                  },
                ]}
                onPress={() => setAmountStr(p.toString())}>
                <Text
                  style={[
                    styles.presetChipText,
                    { color: currentNumeric === p ? '#FFFFFF' : themeColors.text },
                  ]}>
                  {formatRupiah(p)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Daily Estimate Card */}
          <View
            style={[
              styles.dailyCard,
              {
                backgroundColor: isDark ? '#1E293B' : '#EEF2FF',
                borderColor: themeColors.primary,
              },
            ]}>
            <Text style={[styles.dailyText, { color: themeColors.primary }]}>
              💡 Estimasi Jatah Harian: {formatRupiah(estimatedDaily)} / hari
            </Text>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.cancelButton, { borderColor: themeColors.border }]}
              onPress={onClose}>
              <Text style={{ color: themeColors.textSecondary }}>Batal</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.saveButton, { backgroundColor: themeColors.primary }]}
              onPress={handleSave}>
              <Text style={styles.saveButtonText}>Simpan Anggaran</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
  },
  modalContainer: {
    width: '100%',
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.md,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    marginBottom: Spacing.md,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.md,
    height: 52,
  },
  rpPrefix: {
    fontSize: 18,
    fontWeight: '700',
    marginRight: 6,
  },
  input: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
  },
  previewFormatted: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 4,
    textAlign: 'right',
  },
  presetsTitle: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: Spacing.sm,
    marginBottom: 6,
  },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  dailyCard: {
    marginTop: Spacing.md,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  dailyText: {
    fontSize: 12,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  cancelButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  saveButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: BorderRadius.sm,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});
