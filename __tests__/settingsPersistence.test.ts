const store: Record<string, string> = {};

jest.mock('../src/database', () => {
  const localStore: Record<string, string> = {};
  return {
    database: {
      __localStore: localStore,
      localStorage: {
        get: jest.fn(async (key: string) => localStore[key]),
        set: jest.fn(async (key: string, value: string) => {
          localStore[key] = value;
        }),
        remove: jest.fn(async (key: string) => {
          delete localStore[key];
        }),
      },
    },
  };
});

import { useSettingsStore } from '../src/store/useSettingsStore';
import { database } from '../src/database';

describe('useSettingsStore Persistence (WatermelonDB localStorage)', () => {
  beforeEach(() => {
    const localStore = (database as unknown as { __localStore: Record<string, string> }).__localStore;
    for (const k of Object.keys(localStore)) {
      delete localStore[k];
    }
    for (const k of Object.keys(store)) {
      delete store[k];
    }
    jest.clearAllMocks();
  });

  it('should persist targetBudget, cutoffDay, and autoCleanupPhotos when updated and rehydrate on reload', async () => {
    useSettingsStore.getState().setTargetBudget(6000000);
    useSettingsStore.getState().setCutoffDay(15);
    useSettingsStore.getState().setAutoCleanupPhotos(false);

    // Allow async Zustand persist write to flush
    await new Promise<void>((resolve) => setTimeout(resolve, 20));

    const localStore = (database as unknown as { __localStore: Record<string, string> }).__localStore;
    expect(database.localStorage.set).toHaveBeenCalled();
    const savedPayload = localStore['kaskita-settings-storage'];
    expect(savedPayload).toBeDefined();

    // Reset in-memory state to defaults (setState also triggers persist write in Zustand)
    useSettingsStore.setState({
      targetBudget: 10000000,
      cutoffDay: 25,
      autoCleanupPhotos: true,
    });
    await new Promise<void>((resolve) => setTimeout(resolve, 20));

    // Restore saved disk payload to simulate cold app restart
    localStore['kaskita-settings-storage'] = savedPayload;
    await useSettingsStore.persist.rehydrate();

    const restored = useSettingsStore.getState();
    expect(restored.targetBudget).toBe(6000000);
    expect(restored.cutoffDay).toBe(15);
    expect(restored.autoCleanupPhotos).toBe(false);
  });
});
