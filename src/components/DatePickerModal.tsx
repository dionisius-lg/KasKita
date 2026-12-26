import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  useColorScheme,
} from 'react-native';
import { Colors, Spacing, BorderRadius } from '../theme';

interface DatePickerModalProps {
  visible: boolean;
  value: Date;
  onSelect: (date: Date) => void;
  onClose: () => void;
  mode?: 'date' | 'month';
  availableYearMonths?: string[];
}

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

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agt',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const toYearMonth = (year: number, month: number): string =>
  `${year}-${String(month + 1).padStart(2, '0')}`;

export const DatePickerModal: React.FC<DatePickerModalProps> = ({
  visible,
  value,
  onSelect,
  onClose,
  mode = 'date',
  availableYearMonths,
}) => {
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? Colors.dark : Colors.light;

  const [viewYear, setViewYear] = useState(value.getFullYear());
  const [viewMonth, setViewMonth] = useState(value.getMonth());
  const [pickerView, setPickerView] = useState<'days' | 'months' | 'years'>(
    mode === 'month' ? 'months' : 'days'
  );

  useEffect(() => {
    if (visible) {
      setViewYear(value.getFullYear());
      setViewMonth(value.getMonth());
      setPickerView(mode === 'month' ? 'months' : 'days');
    }
  }, [visible, value, mode]);

  const availableSet = useMemo(
    () => (availableYearMonths ? new Set(availableYearMonths) : null),
    [availableYearMonths]
  );

  const availableYears = useMemo(() => {
    if (availableYearMonths && availableYearMonths.length > 0) {
      const years = new Set(availableYearMonths.map((ym) => Number(ym.slice(0, 4))));
      return Array.from(years).sort((a, b) => a - b);
    }
    const baseYear = new Date().getFullYear();
    const list: number[] = [];
    for (let y = baseYear - 5; y <= baseYear + 2; y++) {
      list.push(y);
    }
    return list;
  }, [availableYearMonths]);

  const isYearMonthAllowed = (year: number, month: number): boolean => {
    if (!availableSet) return true;
    return availableSet.has(toYearMonth(year, month));
  };

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

  const handlePrev = () => {
    if (pickerView === 'months') {
      const prevYear = viewYear - 1;
      if (!availableSet || availableYears.includes(prevYear)) {
        setViewYear(prevYear);
      }
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNext = () => {
    if (pickerView === 'months') {
      const nextYear = viewYear + 1;
      if (!availableSet || availableYears.includes(nextYear)) {
        setViewYear(nextYear);
      }
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const today = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(d);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}>
          {/* Header */}
          <View style={styles.header}>
            {pickerView !== 'years' ? (
              <TouchableOpacity onPress={handlePrev} style={styles.navBtn}>
                <Text style={[styles.navText, { color: theme.text }]}>‹</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.navBtn} />
            )}

            <TouchableOpacity
              onPress={() => {
                if (pickerView === 'days') setPickerView('months');
                else if (pickerView === 'months') setPickerView('years');
                else setPickerView(mode === 'month' ? 'months' : 'days');
              }}
              style={styles.titleBtn}>
              <Text style={[styles.monthTitle, { color: theme.text }]}>
                {pickerView === 'days'
                  ? `${MONTH_NAMES[viewMonth]} ${viewYear} ▾`
                  : pickerView === 'months'
                  ? `Tahun ${viewYear} ▾`
                  : 'Pilih Tahun'}
              </Text>
            </TouchableOpacity>

            {pickerView !== 'years' ? (
              <TouchableOpacity onPress={handleNext} style={styles.navBtn}>
                <Text style={[styles.navText, { color: theme.text }]}>›</Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.navBtn} />
            )}
          </View>

          {pickerView === 'years' ? (
            <View style={styles.yearGrid}>
              {availableYears.map((y) => {
                const selected = y === viewYear;
                return (
                  <TouchableOpacity
                    key={y}
                    onPress={() => {
                      setViewYear(y);
                      setPickerView('months');
                    }}
                    style={[
                      styles.yearCell,
                      selected && { backgroundColor: theme.primary },
                    ]}>
                    <Text
                      style={[
                        styles.yearText,
                        { color: selected ? '#FFFFFF' : theme.text },
                      ]}>
                      {y}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : pickerView === 'months' ? (
            <View style={styles.monthGrid}>
              {SHORT_MONTHS.map((label, idx) => {
                const allowed = isYearMonthAllowed(viewYear, idx);
                const selected =
                  viewYear === value.getFullYear() && idx === value.getMonth();
                return (
                  <TouchableOpacity
                    key={label}
                    disabled={!allowed}
                    onPress={() => {
                      setViewMonth(idx);
                      if (mode === 'month') {
                        onSelect(new Date(viewYear, idx, 1));
                        onClose();
                      } else {
                        setPickerView('days');
                      }
                    }}
                    style={[
                      styles.monthCell,
                      selected && { backgroundColor: theme.primary },
                      !allowed && { opacity: 0.3 },
                    ]}>
                    <Text
                      style={[
                        styles.monthCellText,
                        { color: selected ? '#FFFFFF' : theme.text },
                      ]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : (
            <>
              {/* Weekday Labels */}
              <View style={styles.weekRow}>
                {WEEKDAYS.map((day) => (
                  <Text
                    key={day}
                    style={[styles.weekdayText, { color: theme.textSecondary }]}>
                    {day}
                  </Text>
                ))}
              </View>

              {/* Calendar Grid */}
              <View style={styles.grid}>
                {cells.map((day, idx) => {
                  if (day === null) {
                    return <View key={`empty-${idx}`} style={styles.dayCell} />;
                  }
                  const cellDate = new Date(viewYear, viewMonth, day);
                  const selected = isSameDay(cellDate, value);
                  const isToday = isSameDay(cellDate, today);

                  return (
                    <TouchableOpacity
                      key={`day-${day}`}
                      onPress={() => {
                        onSelect(cellDate);
                        onClose();
                      }}
                      activeOpacity={0.7}
                      style={[
                        styles.dayCell,
                        selected && { backgroundColor: theme.primary },
                        !selected && isToday && { borderWidth: 1, borderColor: theme.primary },
                      ]}>
                      <Text
                        style={[
                          styles.dayText,
                          {
                            color: selected ? '#FFFFFF' : theme.text,
                            fontWeight: selected || isToday ? '700' : '400',
                          },
                        ]}>
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* Footer Actions */}
          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => {
                onSelect(new Date());
                onClose();
              }}
              style={styles.footerBtn}>
              <Text style={[styles.footerBtnText, { color: theme.primary }]}>
                {mode === 'month' ? 'Bulan Ini' : 'Hari Ini'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={styles.footerBtn}>
              <Text style={[styles.footerBtnText, { color: theme.textSecondary }]}>
                Tutup
              </Text>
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
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    padding: Spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  navBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  navText: {
    fontSize: 22,
    fontWeight: '600',
  },
  titleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  monthTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: Spacing.xs,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  dayText: {
    fontSize: 14,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  monthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: Spacing.sm,
  },
  monthCell: {
    width: '22.5%',
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  monthCellText: {
    fontSize: 14,
    fontWeight: '600',
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: Spacing.sm,
  },
  yearCell: {
    width: '30.5%',
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
  },
  yearText: {
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
    paddingTop: Spacing.sm,
  },
  footerBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  footerBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
