import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { useSyncStore } from '../store/useSyncStore';
import { supabase } from '../services/supabase';

import { useSettingsStore } from '../store/useSettingsStore';
import {
  processPendingReceiptPhotos,
  cleanupOldReceiptPhotos,
} from '../services/photoService';

/**
 * Manages foreground-only synchronization lifecycle:
 * - Syncs on mount, app foreground transitions, and offline-to-online reconnects (while active).
 * - Pauses Supabase auto-refresh timer when app enters background/inactive to save battery.
 * - Uploads pending receipt photos asynchronously (decoupled from text sync).
 * - Runs receipt photo auto-cleanup (> 90 days) when enabled in settings.
 * - Exposes live sync state to consuming components.
 */
export function useBackgroundSync() {
  const { syncState, isSyncing, lastSyncedAt, lastError, performSync, setSyncState } =
    useSyncStore();

  const appStateRef = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus) || 'active'
  );
  const isOnlineRef = useRef<boolean>(true);

  const executePipeline = async () => {
    const res = await performSync();
    if (res.success) {
      // 1. Upload pending photos to Supabase Storage in background
      await processPendingReceiptPhotos();

      // 2. Auto-cleanup receipts older than 90 days if enabled in settings
      const { autoCleanupPhotos } = useSettingsStore.getState();
      if (autoCleanupPhotos) {
        await cleanupOldReceiptPhotos(90);
      }
    }
  };

  useEffect(() => {
    // 0. Hydrate synced household settings from local DB on mount
    useSettingsStore.getState().loadSyncedSettings();

    // 1. Initial pipeline on hook mount (e.g. app launch or login)
    if (appStateRef.current === 'active') {
      supabase.auth?.startAutoRefresh?.();
      executePipeline();
    }

    // 2. Listen to AppState transitions
    const appStateSubscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        if (nextAppState === 'active') {
          supabase.auth?.startAutoRefresh?.();
          if (appStateRef.current.match(/inactive|background/)) {
            // App returned to foreground -> trigger pipeline
            executePipeline();
          }
        } else if (nextAppState.match(/inactive|background/)) {
          supabase.auth?.stopAutoRefresh?.();
        }
        appStateRef.current = nextAppState;
      }
    );

    // 3. Listen to Network state changes (only sync when app is in foreground)
    const netInfoSubscription = NetInfo.addEventListener((state: NetInfoState) => {
      const isConnected = !!(state.isConnected && state.isInternetReachable !== false);

      if (!isConnected) {
        setSyncState('offline');
        isOnlineRef.current = false;
      } else if (!isOnlineRef.current) {
        isOnlineRef.current = true;
        if (appStateRef.current === 'active') {
          executePipeline();
        }
      }
    });

    return () => {
      appStateSubscription.remove();
      netInfoSubscription();
      supabase.auth?.stopAutoRefresh?.();
    };
  }, []);

  return {
    syncState,
    isSyncing,
    lastSyncedAt,
    lastError,
    performSync,
  };
}
