import {
  getCycleDateRange,
  calculateBudgetStatus,
  clampDayToMonth,
  getLastDayOfMonth,
} from '../src/utils/budgetCalculator';
import { SEED_CATEGORIES, SEED_WALLETS } from '../src/database/seed';

describe('Task 6: Core Business Logic (Offline) & Cut-off Budget Calculations', () => {
  describe('Budget Cycle & Cut-off Date Calculations (docs/02 & docs/16)', () => {
    it('should correctly calculate cycle range when current date is before cutoff day', () => {
      // October 10, 2026, cutoff = 25
      const currentDate = new Date(2026, 9, 10);
      const cycle = getCycleDateRange(currentDate, 25);

      expect(cycle.startDate.getFullYear()).toBe(2026);
      expect(cycle.startDate.getMonth()).toBe(8); // September (0-indexed)
      expect(cycle.startDate.getDate()).toBe(25);

      expect(cycle.endDate.getFullYear()).toBe(2026);
      expect(cycle.endDate.getMonth()).toBe(9); // October (0-indexed)
      expect(cycle.endDate.getDate()).toBe(24);
      expect(cycle.daysRemaining).toBeGreaterThan(0);
    });

    it('should correctly calculate cycle range when current date is on or after cutoff day', () => {
      // October 26, 2026, cutoff = 25
      const currentDate = new Date(2026, 9, 26);
      const cycle = getCycleDateRange(currentDate, 25);

      expect(cycle.startDate.getFullYear()).toBe(2026);
      expect(cycle.startDate.getMonth()).toBe(9); // October
      expect(cycle.startDate.getDate()).toBe(25);

      expect(cycle.endDate.getFullYear()).toBe(2026);
      expect(cycle.endDate.getMonth()).toBe(10); // November
      expect(cycle.endDate.getDate()).toBe(24);
    });

    it('should handle year crossover (December to January)', () => {
      // December 28, 2026, cutoff = 25
      const currentDate = new Date(2026, 11, 28);
      const cycle = getCycleDateRange(currentDate, 25);

      expect(cycle.startDate.getFullYear()).toBe(2026);
      expect(cycle.startDate.getMonth()).toBe(11); // December 2026
      expect(cycle.startDate.getDate()).toBe(25);

      expect(cycle.endDate.getFullYear()).toBe(2027);
      expect(cycle.endDate.getMonth()).toBe(0); // January 2027
      expect(cycle.endDate.getDate()).toBe(24);
    });

    it('should handle February edge cases when cutoff is set to 31 (docs/16 Resolution)', () => {
      // Non-leap year 2027: February has 28 days
      expect(getLastDayOfMonth(2027, 1)).toBe(28);
      expect(clampDayToMonth(2027, 1, 31)).toBe(28);

      // Leap year 2028: February has 29 days
      expect(getLastDayOfMonth(2028, 1)).toBe(29);
      expect(clampDayToMonth(2028, 1, 31)).toBe(29);

      // Testing cycle with cutoff 31 inside February
      const febDate = new Date(2027, 1, 15);
      const cycle = getCycleDateRange(febDate, 31);
      expect(cycle.startDate).toBeDefined();
      expect(cycle.endDate).toBeDefined();
      expect(cycle.daysRemaining).toBeGreaterThan(0);
    });
  });

  describe('Budget Status & Dynamic Warning Levels (docs/02 & docs/03)', () => {
    const targetBudget = 10000000; // Rp 10,000,000
    const daysRemaining = 10;

    it('should return "normal" level when budget remaining > 50%', () => {
      const totalExpense = 4000000; // Remaining Rp 6,000,000 (60%)
      const status = calculateBudgetStatus(targetBudget, totalExpense, daysRemaining);

      expect(status.remainingBudget).toBe(6000000);
      expect(status.budgetRatio).toBe(0.6);
      expect(status.warningLevel).toBe('normal');
      expect(status.isOverLimit).toBe(false);
      expect(status.dailyBudget).toBe(600000); // 6,000,000 / 10 days
    });

    it('should return "warning" (Kuning) level when budget remaining <= 50%', () => {
      const totalExpense = 6000000; // Remaining Rp 4,000,000 (40%)
      const status = calculateBudgetStatus(targetBudget, totalExpense, daysRemaining);

      expect(status.remainingBudget).toBe(4000000);
      expect(status.budgetRatio).toBe(0.4);
      expect(status.warningLevel).toBe('warning');
      expect(status.isOverLimit).toBe(false);
    });

    it('should return "danger" (Merah) level when budget remaining <= 20%', () => {
      const totalExpense = 8500000; // Remaining Rp 1,500,000 (15%)
      const status = calculateBudgetStatus(targetBudget, totalExpense, daysRemaining);

      expect(status.remainingBudget).toBe(1500000);
      expect(status.budgetRatio).toBe(0.15);
      expect(status.warningLevel).toBe('danger');
      expect(status.isOverLimit).toBe(false);
    });

    it('should return "overlimit" and trigger isOverLimit when budget remaining <= 0', () => {
      const totalExpense = 10500000; // Deficit -Rp 500,000
      const status = calculateBudgetStatus(targetBudget, totalExpense, daysRemaining);

      expect(status.remainingBudget).toBe(-500000);
      expect(status.warningLevel).toBe('overlimit');
      expect(status.isOverLimit).toBe(true);
      expect(status.dailyBudget).toBe(0);
    });
  });

  describe('Shared Ledger Rules & Seed Structure (docs/AGENT.MD)', () => {
    it('should ensure "Jatah Istri" is explicitly categorized as an expense (out of system)', () => {
      const istriCategory = SEED_CATEGORIES.find(c => c.name === 'Jatah Istri');
      expect(istriCategory).toBeDefined();
      expect(istriCategory?.type).toBe('expense');
    });

    it('should ensure "Tabungan & Investasi" is explicitly categorized as an expense (out of system)', () => {
      const tabunganCategory = SEED_CATEGORIES.find(c => c.name === 'Tabungan & Investasi');
      expect(tabunganCategory).toBeDefined();
      expect(tabunganCategory?.type).toBe('expense');
    });

    it('should have initial family wallets defined with positive balance', () => {
      expect(SEED_WALLETS.length).toBeGreaterThanOrEqual(3);
      const bcaWallet = SEED_WALLETS.find(w => w.name.includes('BCA'));
      expect(bcaWallet).toBeDefined();
      expect(bcaWallet?.initialBalance).toBeGreaterThan(0);
    });
  });
});
