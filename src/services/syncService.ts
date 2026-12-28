import { synchronize, SyncDatabaseChangeSet } from '@nozbe/watermelondb/sync';
import { database } from '../database';
import { supabase } from './supabase';
import { recalculateAllWalletBalances } from '../database/services/walletService';

export interface SyncResult {
  success: boolean;
  timestamp?: number;
  error?: string;
  recalculatedWallets?: Record<string, number>;
}

export type SyncTable =
  | 'users'
  | 'wallets'
  | 'categories'
  | 'transactions'
  | 'reminders'
  | 'household_settings';
const SYNC_TABLES: SyncTable[] = [
  'users',
  'wallets',
  'categories',
  'transactions',
  'reminders',
  'household_settings',
];

/**
 * Pull changes from Supabase:
 * 1. Primary: RPC pull_changes({ last_pulled_at })
 * 2. Fallback: Direct table query if RPC is unavailable
 */
export async function pullChangesFromSupabase({
  lastPulledAt,
}: {
  lastPulledAt?: number | null;
  schemaVersion?: number;
  migration?: any;
}): Promise<{ changes: SyncDatabaseChangeSet; timestamp: number }> {
  const lastPulledTimestamp = lastPulledAt ? Math.floor(lastPulledAt) : 0;
  const serverTimestamp = Date.now();

  // 1. Attempt Supabase RPC pull_changes
  try {
    const { data, error } = await supabase.rpc('pull_changes', {
      last_pulled_at: lastPulledTimestamp,
    });

    if (!error && data && data.changes) {
      return {
        changes: data.changes,
        timestamp: data.timestamp || serverTimestamp,
      };
    }
  } catch (rpcErr) {
    console.warn('[pullChanges] Supabase RPC pull_changes exception:', rpcErr);
  }

  // 2. Fallback: Query tables directly from Supabase
  const changes: any = {
    users: { created: [], updated: [], deleted: [] },
    wallets: { created: [], updated: [], deleted: [] },
    categories: { created: [], updated: [], deleted: [] },
    transactions: { created: [], updated: [], deleted: [] },
    reminders: { created: [], updated: [], deleted: [] },
    household_settings: { created: [], updated: [], deleted: [] },
  };

  for (const table of SYNC_TABLES) {
    try {
      let query = supabase.from(table).select('*');
      if (lastPulledTimestamp > 0) {
        const isoDate = new Date(lastPulledTimestamp).toISOString();
        query = query.gt('updated_at', isoDate);
      }

      const { data, error } = await query;
      if (error) {
        // Table might not exist yet or offline
        console.warn(`[pullChanges fallback] Query table ${table} warning:`, error.message);
        continue;
      }

      if (data && Array.isArray(data)) {
        if (lastPulledTimestamp === 0) {
          changes[table].created = data;
        } else {
          changes[table].updated = data;
        }
      }
    } catch (e) {
      console.warn(`[pullChanges fallback] Exception on table ${table}:`, e);
    }
  }

  return {
    changes,
    timestamp: serverTimestamp,
  };
}

/**
 * Push changes to Supabase:
 * 1. Primary: RPC push_changes({ changes, last_pulled_at })
 * 2. Fallback: Direct table upserts/updates if RPC is unavailable
 */
export async function pushChangesToSupabase({
  changes,
  lastPulledAt,
}: {
  changes: SyncDatabaseChangeSet;
  lastPulledAt?: number | null;
}): Promise<void> {
  const lastPulledTimestamp = lastPulledAt ? Math.floor(lastPulledAt) : 0;

  // 1. Attempt Supabase RPC push_changes
  try {
    const { error } = await supabase.rpc('push_changes', {
      changes,
      last_pulled_at: lastPulledTimestamp,
    });

    if (!error) {
      return;
    }
    console.warn('[pushChanges] Supabase RPC push_changes warning:', error.message);
  } catch (rpcErr) {
    console.warn('[pushChanges] Supabase RPC push_changes exception:', rpcErr);
  }

  // 2. Fallback: Direct table operations
  const changeEntries = Object.entries(changes) as [
    string,
    { created: any[]; updated: any[]; deleted: string[] }
  ][];

  for (const [table, recordSet] of changeEntries) {
    const recordsToUpsert = [...(recordSet.created || []), ...(recordSet.updated || [])];

    if (recordsToUpsert.length > 0) {
      const { error: upsertError } = await supabase
        .from(table)
        .upsert(recordsToUpsert, { onConflict: 'id' });

      if (upsertError) {
        console.warn(`[pushChanges fallback] Upsert error on ${table}:`, upsertError.message);
      }
    }

    // Handle soft deletes on server
    if (recordSet.deleted && recordSet.deleted.length > 0) {
      if (table === 'transactions') {
        await supabase.from(table).delete().in('id', recordSet.deleted);
      } else {
        await supabase
          .from(table)
          .update({ is_active: false })
          .in('id', recordSet.deleted);
      }
    }
  }
}

/**
 * Execute Cloud Synchronization protocol via WatermelonDB sync engine.
 * Handles pull, push, conflict resolution, and post-sync wallet recalculation.
 */
export async function syncWithCloud(): Promise<SyncResult> {
  try {
    if (!database) {
      return { success: false, error: 'WatermelonDB instance not found.' };
    }

    await synchronize({
      database,
      pullChanges: pullChangesFromSupabase,
      pushChanges: pushChangesToSupabase,
    });

    // Eventual Consistency: Recalculate local wallet balances based on full history
    const recalculatedWallets = await recalculateAllWalletBalances();

    return {
      success: true,
      timestamp: Date.now(),
      recalculatedWallets,
    };
  } catch (error: any) {
    console.warn('[syncWithCloud] Synchronization failed:', error);
    return {
      success: false,
      error: error?.message || 'Gagal tersambung dengan server sinkronisasi.',
    };
  }
}
