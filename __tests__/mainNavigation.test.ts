describe('Dashboard Budget & Warning Logic (02-FUNCTIONAL-REQUIREMENTS.md)', () => {
  const calculateBudgetStatus = (targetBudget: number, totalExpense: number) => {
    const remainingBudget = targetBudget - totalExpense;
    const ratio = targetBudget > 0 ? remainingBudget / targetBudget : 0;

    let warningLevel: 'normal' | 'warning' | 'danger' | 'blocker';
    if (remainingBudget <= 0) {
      warningLevel = 'blocker'; // Full-screen blocker
    } else if (ratio <= 0.2) {
      warningLevel = 'danger'; // Red
    } else if (ratio <= 0.5) {
      warningLevel = 'warning'; // Amber
    } else {
      warningLevel = 'normal'; // Green
    }

    return {
      remainingBudget,
      ratio,
      warningLevel,
    };
  };

  const calculateDailyBudget = (remainingBudget: number, remainingDays: number) => {
    if (remainingDays <= 0 || remainingBudget <= 0) return 0;
    return Math.floor(remainingBudget / remainingDays);
  };

  it('should set warningLevel to normal (green) when budget ratio > 50%', () => {
    const status = calculateBudgetStatus(10000000, 4000000); // 60% remaining
    expect(status.remainingBudget).toBe(6000000);
    expect(status.ratio).toBe(0.6);
    expect(status.warningLevel).toBe('normal');
  });

  it('should set warningLevel to warning (yellow) when budget ratio <= 50% and > 20%', () => {
    const status = calculateBudgetStatus(10000000, 5000000); // 50% remaining
    expect(status.warningLevel).toBe('warning');

    const status2 = calculateBudgetStatus(10000000, 7000000); // 30% remaining
    expect(status2.warningLevel).toBe('warning');
  });

  it('should set warningLevel to danger (red) when budget ratio <= 20% and > 0%', () => {
    const status = calculateBudgetStatus(10000000, 8000000); // 20% remaining
    expect(status.warningLevel).toBe('danger');

    const status2 = calculateBudgetStatus(10000000, 9500000); // 5% remaining
    expect(status2.warningLevel).toBe('danger');
  });

  it('should trigger blocker state when budget is exhausted or exceeded (remaining <= 0)', () => {
    const statusZero = calculateBudgetStatus(10000000, 10000000);
    expect(statusZero.warningLevel).toBe('blocker');

    const statusOver = calculateBudgetStatus(10000000, 10500000);
    expect(statusOver.warningLevel).toBe('blocker');
  });

  it('should correctly calculate daily budget according to remaining days', () => {
    const daily = calculateDailyBudget(6000000, 15);
    expect(daily).toBe(400000);

    // If remaining budget <= 0, daily should safely be 0
    const zeroDaily = calculateDailyBudget(-500000, 10);
    expect(zeroDaily).toBe(0);
  });
});
