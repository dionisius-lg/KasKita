import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import {
  calculateBudgetStatus,
} from '../src/utils/budgetCalculator';
import { useSettingsStore } from '../src/store/useSettingsStore';
import {
  BudgetLimitBlockerModal,
  BudgetLimitDetails,
} from '../src/components/BudgetLimitBlockerModal';
import { formatRupiah } from '../src/utils';

describe('Task 7: In-App Warning Modals & Budget Progress Bar', () => {
  describe('Progress Bar Color & Warning Level Logic', () => {
    const targetBudget = 10000000; // Rp 10.000.000
    const daysRemaining = 15;

    it('should return "normal" (Hijau / Emerald) when sisa > 50%', () => {
      // Expense 4,000,000 -> 6,000,000 remaining (60%)
      const status = calculateBudgetStatus(targetBudget, 4000000, daysRemaining);
      expect(status.warningLevel).toBe('normal');
      expect(status.remainingBudget).toBe(6000000);
      expect(status.budgetRatio).toBe(0.6);
      expect(status.isOverLimit).toBe(false);
    });

    it('should return "warning" (Kuning / Amber) when sisa <= 50% and > 20%', () => {
      // Expense 6,000,000 -> 4,000,000 remaining (40%)
      const status = calculateBudgetStatus(targetBudget, 6000000, daysRemaining);
      expect(status.warningLevel).toBe('warning');
      expect(status.remainingBudget).toBe(4000000);
      expect(status.budgetRatio).toBe(0.4);
      expect(status.isOverLimit).toBe(false);

      // Boundary: Exactly 50% remaining
      const boundaryStatus = calculateBudgetStatus(targetBudget, 5000000, daysRemaining);
      expect(boundaryStatus.warningLevel).toBe('warning');
      expect(boundaryStatus.remainingBudget).toBe(5000000);
      expect(boundaryStatus.budgetRatio).toBe(0.5);
    });

    it('should return "danger" (Merah / Rose) when sisa <= 20% and > 0%', () => {
      // Expense 8,500,000 -> 1,500,000 remaining (15%)
      const status = calculateBudgetStatus(targetBudget, 8500000, daysRemaining);
      expect(status.warningLevel).toBe('danger');
      expect(status.remainingBudget).toBe(1500000);
      expect(status.budgetRatio).toBe(0.15);
      expect(status.isOverLimit).toBe(false);

      // Boundary: Exactly 20% remaining
      const boundaryStatus = calculateBudgetStatus(targetBudget, 8000000, daysRemaining);
      expect(boundaryStatus.warningLevel).toBe('danger');
      expect(boundaryStatus.remainingBudget).toBe(2000000);
    });

    it('should return "overlimit" (Full-Screen Blocker Trigger) when sisa <= 0', () => {
      // Expense 10,000,000 -> 0 remaining
      const exactLimitStatus = calculateBudgetStatus(targetBudget, 10000000, daysRemaining);
      expect(exactLimitStatus.warningLevel).toBe('overlimit');
      expect(exactLimitStatus.remainingBudget).toBe(0);
      expect(exactLimitStatus.isOverLimit).toBe(true);

      // Expense 10,500,000 -> 500,000 deficit (-500,000)
      const breachedStatus = calculateBudgetStatus(targetBudget, 10500000, daysRemaining);
      expect(breachedStatus.warningLevel).toBe('overlimit');
      expect(breachedStatus.remainingBudget).toBe(-500000);
      expect(breachedStatus.isOverLimit).toBe(true);
      expect(breachedStatus.dailyBudget).toBe(0);
    });
  });

  describe('useSettingsStore State Management', () => {
    beforeEach(() => {
      useSettingsStore.setState({
        targetBudget: 10000000,
        cutoffDay: 25,
        autoCleanupPhotos: true,
      });
    });

    it('should have correct default settings', () => {
      const state = useSettingsStore.getState();
      expect(state.targetBudget).toBe(10000000);
      expect(state.cutoffDay).toBe(25);
      expect(state.autoCleanupPhotos).toBe(true);
    });

    it('should update cutoff day correctly', () => {
      useSettingsStore.getState().setCutoffDay(1);
      expect(useSettingsStore.getState().cutoffDay).toBe(1);

      useSettingsStore.getState().setCutoffDay(28);
      expect(useSettingsStore.getState().cutoffDay).toBe(28);
    });

    it('should update target budget correctly', () => {
      useSettingsStore.getState().setTargetBudget(15000000);
      expect(useSettingsStore.getState().targetBudget).toBe(15000000);
    });

    it('should toggle autoCleanupPhotos setting', () => {
      useSettingsStore.getState().setAutoCleanupPhotos(false);
      expect(useSettingsStore.getState().autoCleanupPhotos).toBe(false);

      useSettingsStore.getState().setAutoCleanupPhotos(true);
      expect(useSettingsStore.getState().autoCleanupPhotos).toBe(true);
    });
  });

  describe('BudgetLimitBlockerModal Component', () => {
    const mockDetails: BudgetLimitDetails = {
      targetBudget: 10000000,
      currentExpense: 9500000,
      newExpenseAmount: 800000,
      projectedExpense: 10300000,
      projectedDeficit: 300000,
      daysRemaining: 12,
      cutoffDay: 25,
    };

    it('should render null when details is null', () => {
      let renderer!: ReactTestRenderer.ReactTestRenderer;
      act(() => {
        renderer = ReactTestRenderer.create(
          <BudgetLimitBlockerModal
            visible={true}
            details={null}
            onConfirm={jest.fn()}
            onCancel={jest.fn()}
          />
        );
      });

      expect(renderer.toJSON()).toBeNull();
    });

    it('should render full warning details when visible with valid details', () => {
      let renderer!: ReactTestRenderer.ReactTestRenderer;
      act(() => {
        renderer = ReactTestRenderer.create(
          <BudgetLimitBlockerModal
            visible={true}
            details={mockDetails}
            onConfirm={jest.fn()}
            onCancel={jest.fn()}
          />
        );
      });

      const jsonStr = JSON.stringify(renderer.toJSON());
      expect(jsonStr).toContain('Limit Anggaran Terlampaui!');
      expect(jsonStr).toContain('PERINGATAN OVER-BUDGET');
      expect(jsonStr).toContain(formatRupiah(mockDetails.targetBudget));
      expect(jsonStr).toContain(formatRupiah(mockDetails.currentExpense));
      expect(jsonStr).toContain(formatRupiah(mockDetails.projectedExpense));
      expect(jsonStr).toContain(formatRupiah(mockDetails.projectedDeficit));
      expect(jsonStr).toContain(mockDetails.daysRemaining.toString());
      expect(jsonStr).toContain('hari');
    });

    it('should trigger onCancel when "Batalkan Transaksi" is pressed', () => {
      const handleCancel = jest.fn();
      const handleConfirm = jest.fn();

      let renderer!: ReactTestRenderer.ReactTestRenderer;
      act(() => {
        renderer = ReactTestRenderer.create(
          <BudgetLimitBlockerModal
            visible={true}
            details={mockDetails}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
          />
        );
      });

      const cancelButton = renderer.root.findByProps({
        accessibilityLabel: 'Batalkan Transaksi',
      });
      act(() => {
        cancelButton.props.onPress();
      });

      expect(handleCancel).toHaveBeenCalledTimes(1);
      expect(handleConfirm).not.toHaveBeenCalled();
    });

    it('should trigger onConfirm (double confirmation) when "Lanjutkan" is pressed', () => {
      const handleCancel = jest.fn();
      const handleConfirm = jest.fn();

      let renderer!: ReactTestRenderer.ReactTestRenderer;
      act(() => {
        renderer = ReactTestRenderer.create(
          <BudgetLimitBlockerModal
            visible={true}
            details={mockDetails}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
          />
        );
      });

      const overrideButton = renderer.root.findByProps({
        accessibilityLabel: 'Lanjutkan simpan transaksi over budget',
      });
      act(() => {
        overrideButton.props.onPress();
      });

      expect(handleConfirm).toHaveBeenCalledTimes(1);
      expect(handleCancel).not.toHaveBeenCalled();
    });
  });

  describe('Over-Budget Detection Logic for Expense Transactions', () => {
    it('should detect when an expense would breach the budget', () => {
      const targetBudget = 10000000;
      const currentExpense = 9800000;
      const remainingBudget = targetBudget - currentExpense; // 200.000

      const newExpenseSmall = 150000;
      const projectedRemainingSmall = remainingBudget - newExpenseSmall; // 50.000 > 0
      const isBreachedSmall = projectedRemainingSmall <= 0;
      expect(isBreachedSmall).toBe(false);

      const newExpenseBreach = 500000;
      const projectedRemainingBreach = remainingBudget - newExpenseBreach; // -300.000 <= 0
      const isBreachedLarge = projectedRemainingBreach <= 0;
      expect(isBreachedLarge).toBe(true);
      expect(Math.abs(projectedRemainingBreach)).toBe(300000);
    });

    it('should always trigger over-budget when current budget is already depleted or negative', () => {
      const targetBudget = 10000000;
      const currentExpense = 10200000;
      const remainingBudget = targetBudget - currentExpense; // -200.000

      const anyNewExpense = 50000;
      const projectedRemaining = remainingBudget - anyNewExpense; // -250.000 <= 0
      expect(projectedRemaining <= 0).toBe(true);
      expect(Math.abs(projectedRemaining)).toBe(250000);
    });
  });
});
