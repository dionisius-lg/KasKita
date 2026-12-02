import {
  pullChangesFromSupabase,
  pushChangesToSupabase,
  syncWithCloud,
} from '../src/services/syncService';
import { supabase } from '../src/services/supabase';
import { useSyncStore } from '../src/store/useSyncStore';
import * as walletService from '../src/database/services/walletService';

// Mock dependencies
jest.mock('@nozbe/watermelondb/sync', () => ({
  synchronize: jest.fn(async ({ pullChanges, pushChanges }) => {
    // Simulate synchronize invoking pullChanges and pushChanges
    await pullChanges({ lastPulledAt: 1000 });
    await pushChanges({
      changes: {
        transactions: {
          created: [{ id: 'trx-1', amount: 50000, category_id: 'cat-makan', wallet_id: 'w-1' }],
          updated: [],
          deleted: ['trx-del-1'],
        },
        wallets: { created: [], updated: [], deleted: [] },
        categories: { created: [], updated: [], deleted: [] },
        users: { created: [], updated: [], deleted: [] },
        reminders: { created: [], updated: [], deleted: [] },
      },
      lastPulledAt: 1000,
    });
  }),
}));

describe('Task 8: Background Cloud Sync (08-OFFLINE-FIRST-SYNC-SPEC)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useSyncStore.getState().resetSyncState();
  });

  describe('pullChangesFromSupabase', () => {
    it('should pull changes successfully using Supabase RPC pull_changes', async () => {
      const mockChanges = {
        users: { created: [], updated: [], deleted: [] },
        wallets: { created: [], updated: [], deleted: [] },
        categories: { created: [], updated: [], deleted: [] },
        transactions: {
          created: [{ id: 'trx-remote-1', amount: 150000 }],
          updated: [],
          deleted: [],
        },
        reminders: { created: [], updated: [], deleted: [] },
      };

      const rpcSpy = jest.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: { changes: mockChanges, timestamp: 1700000000000 },
        error: null,
      } as any);

      const result = await pullChangesFromSupabase({ lastPulledAt: 1699999000000 });

      expect(rpcSpy).toHaveBeenCalledWith('pull_changes', {
        last_pulled_at: 1699999000000,
      });
      expect(result.changes).toEqual(mockChanges);
      expect(result.timestamp).toBe(1700000000000);
    });

    it('should fallback to table querying if RPC pull_changes is unavailable', async () => {
      jest.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: { message: 'function pull_changes does not exist' },
      } as any);

      const fromSpy = jest.spyOn(supabase, 'from').mockReturnValue({
        select: jest.fn().mockReturnValue({
          gt: jest.fn().mockResolvedValue({
            data: [{ id: 'trx-fallback-1', amount: 200000 }],
            error: null,
          }),
        }),
      } as any);

      const result = await pullChangesFromSupabase({ lastPulledAt: 1699999000000 });

      expect(fromSpy).toHaveBeenCalled();
      expect(result.timestamp).toBeGreaterThan(0);
      expect(result.changes).toBeDefined();
    });
  });

  describe('pushChangesToSupabase', () => {
    it('should push changes successfully using Supabase RPC push_changes', async () => {
      const rpcSpy = jest.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: null,
      } as any);

      const mockChanges = {
        transactions: {
          created: [{ id: 'trx-local-1', amount: 50000 }],
          updated: [],
          deleted: [],
        },
        wallets: { created: [], updated: [], deleted: [] },
        categories: { created: [], updated: [], deleted: [] },
        users: { created: [], updated: [], deleted: [] },
        reminders: { created: [], updated: [], deleted: [] },
      };

      await pushChangesToSupabase({
        changes: mockChanges as any,
        lastPulledAt: 1699999000000,
      });

      expect(rpcSpy).toHaveBeenCalledWith('push_changes', {
        changes: mockChanges,
        last_pulled_at: 1699999000000,
      });
    });

    it('should fallback to direct table upserts if RPC push_changes fails', async () => {
      jest.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: { message: 'RPC error' },
      } as any);

      const upsertMock = jest.fn().mockResolvedValue({ error: null });
      const deleteMock = jest.fn().mockReturnValue({
        in: jest.fn().mockResolvedValue({ error: null }),
      });

      jest.spyOn(supabase, 'from').mockReturnValue({
        upsert: upsertMock,
        delete: deleteMock,
      } as any);

      const mockChanges = {
        transactions: {
          created: [{ id: 'trx-1', amount: 75000 }],
          updated: [],
          deleted: ['trx-del-1'],
        },
      };

      await pushChangesToSupabase({
        changes: mockChanges as any,
        lastPulledAt: 1000,
      });

      expect(upsertMock).toHaveBeenCalledWith([{ id: 'trx-1', amount: 75000 }], {
        onConflict: 'id',
      });
      expect(deleteMock).toHaveBeenCalled();
    });
  });

  describe('Post-Sync Eventual Consistency (recalculateAllWalletBalances)', () => {
    it('should invoke recalculateAllWalletBalances during sync', async () => {
      const recalculateSpy = jest
        .spyOn(walletService, 'recalculateAllWalletBalances')
        .mockResolvedValueOnce({ 'w-utama': 5000000, 'w-cash': 200000 });

      jest.spyOn(supabase, 'rpc').mockResolvedValue({
        data: { changes: {}, timestamp: Date.now() },
        error: null,
      } as any);

      const result = await syncWithCloud();

      expect(result.success).toBe(true);
      expect(recalculateSpy).toHaveBeenCalled();
      expect(result.recalculatedWallets).toEqual({
        'w-utama': 5000000,
        'w-cash': 200000,
      });
    });
  });

  describe('useSyncStore & Observability', () => {
    it('should manage sync state lifecycle correctly on success', async () => {
      jest.spyOn(walletService, 'recalculateAllWalletBalances').mockResolvedValueOnce({
        'w-1': 1000000,
      });
      jest.spyOn(supabase, 'rpc').mockResolvedValue({
        data: { changes: {}, timestamp: Date.now() },
        error: null,
      } as any);

      const store = useSyncStore.getState();
      expect(store.syncState).toBe('synced');
      expect(store.isSyncing).toBe(false);

      const syncPromise = store.performSync();
      // Should immediately transition to syncing
      expect(useSyncStore.getState().syncState).toBe('syncing');
      expect(useSyncStore.getState().isSyncing).toBe(true);

      const res = await syncPromise;
      expect(res.success).toBe(true);

      // Successfully synced
      expect(useSyncStore.getState().syncState).toBe('synced');
      expect(useSyncStore.getState().isSyncing).toBe(false);
      expect(useSyncStore.getState().lastSyncedAt).toBeInstanceOf(Date);
      expect(useSyncStore.getState().lastError).toBeNull();
    });

    it('should set syncState to "offline" and record lastError on failure without crashing', async () => {
      const syncEngine = require('@nozbe/watermelondb/sync');
      jest.spyOn(syncEngine, 'synchronize').mockRejectedValueOnce(new Error('Network offline'));

      const store = useSyncStore.getState();
      const res = await store.performSync();

      expect(res.success).toBe(false);
      expect(useSyncStore.getState().syncState).toBe('offline');
      expect(useSyncStore.getState().isSyncing).toBe(false);
      expect(useSyncStore.getState().lastError).toBe('Network offline');
    });
  });
});
