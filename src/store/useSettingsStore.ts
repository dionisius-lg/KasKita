import { create } from 'zustand';

export interface SettingsState {
  targetBudget: number;
  cutoffDay: number;
  autoCleanupPhotos: boolean;
  setTargetBudget: (budget: number) => void;
  setCutoffDay: (day: number) => void;
  setAutoCleanupPhotos: (enabled: boolean) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  targetBudget: 10000000, // Default monthly target budget (Rp 10,000,000)
  cutoffDay: 25,          // Default cycle cut-off day
  autoCleanupPhotos: true, // Auto-cleanup receipts older than 3 months enabled by default
  setTargetBudget: (targetBudget: number) => set({ targetBudget }),
  setCutoffDay: (cutoffDay: number) => set({ cutoffDay }),
  setAutoCleanupPhotos: (autoCleanupPhotos: boolean) => set({ autoCleanupPhotos }),
}));
