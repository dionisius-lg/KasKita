import { create } from 'zustand';
import { createJSONStorage, persist, StateStorage } from 'zustand/middleware';
import { database } from '../database';
import {
  getHouseholdSettings,
  saveHouseholdSettings,
  DEFAULT_TARGET_BUDGET,
  DEFAULT_CUTOFF_DAY,
} from '../database/services/settingsService';

export interface SettingsState {
  targetBudget: number;
  cutoffDay: number;
  autoCleanupPhotos: boolean;
  categoryOrder: string[];
  walletOrder: string[];
  reminderOrder: string[];
  setTargetBudget: (budget: number) => void;
  setCutoffDay: (day: number) => void;
  setAutoCleanupPhotos: (enabled: boolean) => void;
  setCategoryOrder: (order: string[]) => void;
  setWalletOrder: (order: string[]) => void;
  setReminderOrder: (order: string[]) => void;
  loadSyncedSettings: () => Promise<void>;
}

/**
 * Sorts items according to a persisted list of IDs.
 * Unlisted items are appended in their original relative order.
 */
export function sortByOrder<T extends { id: string }>(
  items: T[],
  order: string[]
): T[] {
  if (!order || order.length === 0) {
    return items;
  }
  const indexMap = new Map<string, number>();
  order.forEach((id, idx) => indexMap.set(id, idx));

  return [...items].sort((a, b) => {
    const idxA = indexMap.get(a.id);
    const idxB = indexMap.get(b.id);
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return 0;
  });
}

export const sortByCategoryOrder = sortByOrder;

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
      targetBudget: DEFAULT_TARGET_BUDGET,
      cutoffDay: DEFAULT_CUTOFF_DAY,
      autoCleanupPhotos: true, // Auto-cleanup receipts older than 3 months enabled by default
      categoryOrder: [],
      walletOrder: [],
      reminderOrder: [],
      setTargetBudget: (targetBudget: number) => {
        set({ targetBudget });
        saveHouseholdSettings({ targetBudget }).catch(() => undefined);
      },
      setCutoffDay: (cutoffDay: number) => {
        set({ cutoffDay });
        saveHouseholdSettings({ cutoffDay }).catch(() => undefined);
      },
      setAutoCleanupPhotos: (autoCleanupPhotos: boolean) => set({ autoCleanupPhotos }),
      setCategoryOrder: (categoryOrder: string[]) => set({ categoryOrder }),
      setWalletOrder: (walletOrder: string[]) => set({ walletOrder }),
      setReminderOrder: (reminderOrder: string[]) => set({ reminderOrder }),
      loadSyncedSettings: async () => {
        const synced = await getHouseholdSettings();
        if (synced) {
          set({
            targetBudget: synced.targetBudget,
            cutoffDay: synced.cutoffDay,
          });
        }
      },
    }),
    {
      name: 'kaskita-settings-storage',
      storage: createJSONStorage(() => watermelondbStorage),
      partialize: (state) => ({
        targetBudget: state.targetBudget,
        cutoffDay: state.cutoffDay,
        autoCleanupPhotos: state.autoCleanupPhotos,
        categoryOrder: state.categoryOrder,
        walletOrder: state.walletOrder,
        reminderOrder: state.reminderOrder,
      }),
    }
  )
);
