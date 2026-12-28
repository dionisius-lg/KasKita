import { database } from '../index';
import HouseholdSettings from '../models/HouseholdSettings';

export const HOUSEHOLD_SETTINGS_ID = 'default-household-settings';
export const DEFAULT_TARGET_BUDGET = 10000000;
export const DEFAULT_CUTOFF_DAY = 25;

export interface HouseholdSettingsData {
  targetBudget: number;
  cutoffDay: number;
}

/**
 * Reads shared household settings (targetBudget, cutoffDay) from WatermelonDB.
 * Returns null if no synced/saved record exists yet.
 */
export const getHouseholdSettings = async (): Promise<HouseholdSettingsData | null> => {
  if (!database || typeof database.get !== 'function') {
    return null;
  }

  try {
    const collection = database.get<HouseholdSettings>('household_settings');
    const existing = await collection.find(HOUSEHOLD_SETTINGS_ID).catch(() => null);
    if (!existing) {
      return null;
    }

    return {
      targetBudget: existing.targetBudget ?? DEFAULT_TARGET_BUDGET,
      cutoffDay: existing.cutoffDay ?? DEFAULT_CUTOFF_DAY,
    };
  } catch {
    return null;
  }
};

/**
 * Creates or updates the singleton household_settings record in WatermelonDB
 * so changes sync automatically to Supabase across family devices.
 */
export const saveHouseholdSettings = async (
  partial: Partial<HouseholdSettingsData>
): Promise<void> => {
  if (!database || typeof database.get !== 'function' || typeof database.write !== 'function') {
    return;
  }

  await database.write(async () => {
    const collection = database.get<HouseholdSettings>('household_settings');
    const existing = await collection.find(HOUSEHOLD_SETTINGS_ID).catch(() => null);

    if (existing) {
      await existing.update((record) => {
        if (typeof partial.targetBudget === 'number') {
          record.targetBudget = partial.targetBudget;
        }
        if (typeof partial.cutoffDay === 'number') {
          record.cutoffDay = partial.cutoffDay;
        }
      });
    } else {
      await collection.create((record) => {
        record._raw.id = HOUSEHOLD_SETTINGS_ID;
        record.targetBudget =
          typeof partial.targetBudget === 'number'
            ? partial.targetBudget
            : DEFAULT_TARGET_BUDGET;
        record.cutoffDay =
          typeof partial.cutoffDay === 'number'
            ? partial.cutoffDay
            : DEFAULT_CUTOFF_DAY;
      });
    }
  });
};
