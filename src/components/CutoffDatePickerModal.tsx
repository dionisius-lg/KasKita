import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  useColorScheme,
} from 'react-native';
import { AppAlert as Alert } from '../store/useAlertStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius } from '../theme';
import { useSettingsStore } from '../store/useSettingsStore';

interface CutoffDatePickerModalProps {
  visible: boolean;
  onClose: () => void;
}

export const CutoffDatePickerModal: React.FC<CutoffDatePickerModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { cutoffDay, setCutoffDay } = useSettingsStore();
  const [selectedDay, setSelectedDay] = useState(cutoffDay);

  const days = Array.from({ length: 31 }, (_, i) => i + 1);

  const handleSave = () => {
    setCutoffDay(selectedDay);
    Alert.alert(
      'Tanggal Cut-off Tersimpan',
      `Siklus keuangan bulanan keluarga sekarang dihitung mulai setiap tanggal ${selectedDay}.`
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
            Atur Tanggal Cut-off Siklus Bulanan
          </Text>
          <Text style={[styles.subtitle, { color: themeColors.textSecondary }]}>
            Pilih tanggal dimulainya siklus pengeluaran dan perhitungan anggaran bulanan keluarga Anda:
          </Text>

          {/* Days Grid */}
          <ScrollView style={styles.scrollArea}>
            <View style={styles.grid}>
              {days.map((day) => {
                const isSelected = selectedDay === day;
                return (
                  <TouchableOpacity
                    key={day}
                    style={[
                      styles.dayButton,
                      {
                        backgroundColor: isSelected
                          ? themeColors.primary
                          : isDark
                          ? '#1F2937'
                          : '#F3F4F6',
                        borderColor: isSelected
                          ? themeColors.primary
                          : themeColors.border,
                      },
                    ]}
                    onPress={() => setSelectedDay(day)}>
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: isSelected ? '#FFFFFF' : themeColors.text,
                          fontWeight: isSelected ? '700' : '500',
                        },
                      ]}>
                      {day}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          {/* Explanation Banner */}
          <View
            style={[
              styles.infoBox,
              {
                backgroundColor: isDark ? '#1E293B' : '#EEF2FF',
                borderColor: themeColors.primary,
              },
            ]}>
            <Text style={[styles.infoText, { color: themeColors.primary }]}>
              💡 Siklus aktif: Tanggal {selectedDay} s/d tanggal {selectedDay === 1 ? 'akhir bulan' : selectedDay - 1}.
              {selectedDay > 28 && '\n(Untuk bulan pendek seperti Feb, sistem otomatis menyesuaikan ke hari terakhir bulan).'}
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
              <Text style={styles.saveButtonText}>Simpan Tanggal {selectedDay}</Text>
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
    maxHeight: '85%',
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
  scrollArea: {
    maxHeight: 240,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  dayButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: 15,
  },
  infoBox: {
    marginTop: Spacing.md,
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  infoText: {
    fontSize: 12,
    lineHeight: 16,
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
