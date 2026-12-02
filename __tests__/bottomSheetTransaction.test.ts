import { useTransactionModalStore } from '../src/store/useTransactionModalStore';
import {
  formatRupiah,
  parseRupiah,
  formatDateIndo,
  toISODateString,
} from '../src/utils/formatters';

describe('Task 5: The Expandable Bottom Sheet & Utilities', () => {
  beforeEach(() => {
    // Reset modal store before each test
    useTransactionModalStore.getState().closeModal();
  });

  describe('Zustand Modal Store (useTransactionModalStore)', () => {
    it('should have modal closed by default', () => {
      const state = useTransactionModalStore.getState();
      expect(state.isOpen).toBe(false);
      expect(state.isExpanded).toBe(false);
      expect(state.initialParams).toBeUndefined();
    });

    it('should open modal in Collapsed phase by default (< 10s input)', () => {
      useTransactionModalStore.getState().openModal();
      const state = useTransactionModalStore.getState();
      expect(state.isOpen).toBe(true);
      expect(state.isExpanded).toBe(false);
    });

    it('should open modal in Expanded phase when specified', () => {
      useTransactionModalStore.getState().openModal({
        type: 'expense',
        amount: 250000,
        categoryId: 'cat-makan',
        note: 'Makan siang keluarga',
        isExpanded: true,
      });

      const state = useTransactionModalStore.getState();
      expect(state.isOpen).toBe(true);
      expect(state.isExpanded).toBe(true);
      expect(state.initialParams?.amount).toBe(250000);
      expect(state.initialParams?.note).toBe('Makan siang keluarga');
    });

    it('should toggle between Collapsed and Expanded states', () => {
      useTransactionModalStore.getState().openModal();
      expect(useTransactionModalStore.getState().isExpanded).toBe(false);

      useTransactionModalStore.getState().toggleExpanded();
      expect(useTransactionModalStore.getState().isExpanded).toBe(true);

      useTransactionModalStore.getState().toggleExpanded();
      expect(useTransactionModalStore.getState().isExpanded).toBe(false);
    });

    it('should set expanded state directly', () => {
      useTransactionModalStore.getState().openModal();
      useTransactionModalStore.getState().setExpanded(true);
      expect(useTransactionModalStore.getState().isExpanded).toBe(true);

      useTransactionModalStore.getState().setExpanded(false);
      expect(useTransactionModalStore.getState().isExpanded).toBe(false);
    });

    it('should reset all states when closeModal is called', () => {
      useTransactionModalStore.getState().openModal({
        type: 'expense',
        amount: 100000,
        isExpanded: true,
      });

      useTransactionModalStore.getState().closeModal();
      const state = useTransactionModalStore.getState();
      expect(state.isOpen).toBe(false);
      expect(state.isExpanded).toBe(false);
      expect(state.initialParams).toBeUndefined();
    });
  });

  describe('Currency & Date Formatting Helpers', () => {
    it('should format numbers to Indonesian Rupiah correctly', () => {
      expect(formatRupiah(0)).toBe('Rp 0');
      expect(formatRupiah(50000)).toBe('Rp 50.000');
      expect(formatRupiah(1250000)).toBe('Rp 1.250.000');
      expect(formatRupiah(10000000)).toBe('Rp 10.000.000');
    });

    it('should handle string inputs and empty/null values gracefully', () => {
      expect(formatRupiah('')).toBe('Rp 0');
      expect(formatRupiah('50000')).toBe('Rp 50.000');
      expect(formatRupiah('abc')).toBe('Rp 0');
    });

    it('should parse formatted rupiah string back to raw integer', () => {
      expect(parseRupiah('Rp 50.000')).toBe(50000);
      expect(parseRupiah('1.250.000')).toBe(1250000);
      expect(parseRupiah('0')).toBe(0);
      expect(parseRupiah('')).toBe(0);
      expect(parseRupiah('Rp 15.000.000')).toBe(15000000);
    });

    it('should format dates to Indonesian format', () => {
      const testDate = new Date(2026, 9, 9); // Oct 9, 2026
      expect(formatDateIndo(testDate)).toBe('09 Okt 2026');
    });

    it('should convert date to ISO YYYY-MM-DD format for backdating', () => {
      const testDate = new Date(2026, 9, 9);
      expect(toISODateString(testDate)).toBe('2026-10-09');
    });
  });
});
