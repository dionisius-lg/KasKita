/**
 * Budget cycle date and warning threshold calculation utilities.
 */

export interface CycleDateRange {
  startDate: Date;
  endDate: Date;
  daysRemaining: number;
  totalDaysInCycle: number;
}

export type BudgetWarningLevel = 'normal' | 'warning' | 'danger' | 'overlimit';

export interface BudgetStatus {
  targetBudget: number;
  totalExpense: number;
  remainingBudget: number;
  budgetRatio: number;
  dailyBudget: number;
  daysRemaining: number;
  warningLevel: BudgetWarningLevel;
  isOverLimit: boolean;
}

/**
 * Get the last day of a given year and month (0-indexed month)
 */
export const getLastDayOfMonth = (year: number, month: number): number => {
  return new Date(year, month + 1, 0).getDate();
};

/**
 * Clamp a day of month to the valid range of that specific month.
 * Handles edge cases like cutoffDay = 31 in February (clamped to 28/29).
 */
export const clampDayToMonth = (year: number, month: number, targetDay: number): number => {
  const maxDay = getLastDayOfMonth(year, month);
  return Math.min(Math.max(1, targetDay), maxDay);
};

/**
 * Calculates the cycle start and end dates based on a custom cut-off day (e.g. 25).
 * Cycle example for cutoffDay = 25:
 * - If today is Oct 10, current cycle is: Sep 25 - Oct 24.
 * - If today is Oct 26, current cycle is: Oct 25 - Nov 24.
 */
export const getCycleDateRange = (currentDate: Date = new Date(), cutoffDay: number = 25): CycleDateRange => {
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed
  const day = currentDate.getDate();

  let startYear = year;
  let startMonth = month;
  let endYear = year;
  let endMonth = month;

  if (day >= cutoffDay) {
    // Current cycle starts in this month, ends next month
    startMonth = month;
    if (month === 11) {
      endYear = year + 1;
      endMonth = 0;
    } else {
      endMonth = month + 1;
    }
  } else {
    // Current cycle started in previous month, ends this month
    endMonth = month;
    if (month === 0) {
      startYear = year - 1;
      startMonth = 11;
    } else {
      startMonth = month - 1;
    }
  }

  const clampedStartDay = clampDayToMonth(startYear, startMonth, cutoffDay);
  const startDate = new Date(startYear, startMonth, clampedStartDay, 0, 0, 0, 0);

  // End date is (cutoffDay - 1) of the endMonth
  const targetEndDay = cutoffDay - 1 === 0 ? 31 : cutoffDay - 1;
  const clampedEndDay = clampDayToMonth(endYear, endMonth, targetEndDay);
  const endDate = new Date(endYear, endMonth, clampedEndDay, 23, 59, 59, 999);

  // Days remaining calculation
  const msPerDay = 24 * 60 * 60 * 1000;
  const remainingMs = endDate.getTime() - currentDate.getTime();
  const daysRemaining = Math.max(1, Math.ceil(remainingMs / msPerDay));

  const totalCycleMs = endDate.getTime() - startDate.getTime();
  const totalDaysInCycle = Math.max(1, Math.ceil(totalCycleMs / msPerDay));

  return {
    startDate,
    endDate,
    daysRemaining,
    totalDaysInCycle,
  };
};

/**
 * Calculate budget metrics and warning level:
 * - Remaining > 50%: normal (Emerald)
 * - Remaining <= 50%: warning (Amber)
 * - Remaining <= 20%: danger (Rose)
 * - Remaining <= 0%: overlimit (Full-screen blocker trigger)
 */
export const calculateBudgetStatus = (
  targetBudget: number,
  totalExpense: number,
  daysRemaining: number
): BudgetStatus => {
  const remainingBudget = targetBudget - totalExpense;
  const budgetRatio = targetBudget > 0 ? remainingBudget / targetBudget : 0;
  const dailyBudget = daysRemaining > 0 ? Math.max(0, Math.floor(remainingBudget / daysRemaining)) : 0;

  let warningLevel: BudgetWarningLevel = 'normal';
  if (remainingBudget <= 0) {
    warningLevel = 'overlimit';
  } else if (budgetRatio <= 0.2) {
    warningLevel = 'danger';
  } else if (budgetRatio <= 0.5) {
    warningLevel = 'warning';
  }

  return {
    targetBudget,
    totalExpense,
    remainingBudget,
    budgetRatio,
    dailyBudget,
    daysRemaining,
    warningLevel,
    isOverLimit: remainingBudget <= 0,
  };
};
