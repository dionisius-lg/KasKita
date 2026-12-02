import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import NetInfo, { NetInfoState } from '@react-native-community/netinfo';
import { useSyncStore } from '../store/useSyncStore';

import { useSettingsStore } from '../store/useSettingsStore';
import {
  processPendingReceiptPhotos,
  cleanupOldReceiptPhotos,
} from '../services/photoService';

/**
 * Manages background synchronization lifecycle:
 * - Syncs on mount, app foreground transitions, and offline-to-online reconnects.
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
    // 1. Initial pipeline on hook mount (e.g. app launch or login)
    executePipeline();

    // 2. Listen to AppState transitions
    const appStateSubscription = AppState.addEventListener(
      'change',
      (nextAppState: AppStateStatus) => {
        if (
          appStateRef.current.match(/inactive|background/) &&
          nextAppState === 'active'
        ) {
          // App returned to foreground -> trigger pipeline
          executePipeline();
        }
        appStateRef.current = nextAppState;
      }
    );

    // 3. Listen to Network state changes
    const netInfoSubscription = NetInfo.addEventListener((state: NetInfoState) => {
      const isConnected = !!(state.isConnected && state.isInternetReachable !== false);

      if (!isConnected) {
        setSyncState('offline');
        isOnlineRef.current = false;
      } else if (!isOnlineRef.current) {
        // Network reconnected! Trigger catch-up pipeline
        isOnlineRef.current = true;
        executePipeline();
      }
    });

    return () => {
      appStateSubscription.remove();
      netInfoSubscription();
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
