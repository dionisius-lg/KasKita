import { create } from 'zustand';
import { SyncState } from '../components/AppHeader';
import { syncWithCloud, SyncResult } from '../services/syncService';
import { useSettingsStore } from './useSettingsStore';

export interface SyncStoreState {
  syncState: SyncState;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  lastError: string | null;
  recalculatedWallets: Record<string, number> | null;
  performSync: (options?: { silent?: boolean }) => Promise<SyncResult>;
  setSyncState: (state: SyncState) => void;
  resetSyncState: () => void;
}

export const useSyncStore = create<SyncStoreState>((set, get) => ({
  syncState: 'synced',
  isSyncing: false,
  lastSyncedAt: null,
  lastError: null,
  recalculatedWallets: null,

  setSyncState: (syncState: SyncState) => set({ syncState }),

  resetSyncState: () =>
    set({
      syncState: 'synced',
      isSyncing: false,
      lastError: null,
    }),

  performSync: async () => {
    if (get().isSyncing) {
      return { success: false, error: 'Sinkronisasi sedang berjalan...' };
    }

    set({ isSyncing: true, syncState: 'syncing', lastError: null });

    const result = await syncWithCloud();

    if (result.success) {
      useSettingsStore
        .getState()
        .loadSyncedSettings()
        .catch(() => undefined);
      set({
        syncState: 'synced',
        isSyncing: false,
        lastSyncedAt: new Date(result.timestamp || Date.now()),
        lastError: null,
        recalculatedWallets: result.recalculatedWallets || null,
      });
    } else {
      set({
        syncState: 'offline',
        isSyncing: false,
        lastError: result.error || 'Sinkronisasi gagal atau sedang offline.',
      });
    }

    return result;
  },
}));
