import { create } from 'zustand';
import { createJSONStorage, persist, StateStorage } from 'zustand/middleware';
import { database } from '../database';

export interface SettingsState {
  targetBudget: number;
  cutoffDay: number;
  autoCleanupPhotos: boolean;
  setTargetBudget: (budget: number) => void;
  setCutoffDay: (day: number) => void;
  setAutoCleanupPhotos: (enabled: boolean) => void;
}

const watermelondbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      if (!database?.localStorage) {
        return null;
      }
      const value = await database.localStorage.get<string>(name);
      return typeof value === 'string' ? value : null;
    } catch (error) {
      console.warn('[useSettingsStore] Failed to read persisted settings:', error);
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      if (!database?.localStorage) {
        return;
      }
      await database.localStorage.set(name, value);
    } catch (error) {
      console.warn('[useSettingsStore] Failed to persist settings:', error);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      if (!database?.localStorage) {
        return;
      }
      await database.localStorage.remove(name);
    } catch (error) {
      console.warn('[useSettingsStore] Failed to remove persisted settings:', error);
    }
  },
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      targetBudget: 10000000, // Default monthly target budget (Rp 10,000,000)
      cutoffDay: 25,          // Default cycle cut-off day
      autoCleanupPhotos: true, // Auto-cleanup receipts older than 3 months enabled by default
      setTargetBudget: (targetBudget: number) => set({ targetBudget }),
      setCutoffDay: (cutoffDay: number) => set({ cutoffDay }),
      setAutoCleanupPhotos: (autoCleanupPhotos: boolean) => set({ autoCleanupPhotos }),
    }),
    {
      name: 'kaskita-settings-storage',
      storage: createJSONStorage(() => watermelondbStorage),
      partialize: (state) => ({
        targetBudget: state.targetBudget,
        cutoffDay: state.cutoffDay,
        autoCleanupPhotos: state.autoCleanupPhotos,
      }),
    }
  )
);
