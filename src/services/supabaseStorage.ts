import * as Keychain from 'react-native-keychain';

/**
 * Keychain storage adapter for Supabase Auth.
 * Uses native secure storage instead of AsyncStorage.
 */
export const KeychainStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      const credentials = await Keychain.getGenericPassword({ service: key });
      if (credentials && credentials.password) {
        return credentials.password;
      }
      return null;
    } catch (error) {
      console.warn(`[KeychainStorage] Failed to get item for service "${key}":`, error);
      return null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      await Keychain.setGenericPassword('supabase_auth_session', value, {
        service: key,
        accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } catch (error) {
      console.error(`[KeychainStorage] Failed to set item for service "${key}":`, error);
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      await Keychain.resetGenericPassword({ service: key });
    } catch (error) {
      console.error(`[KeychainStorage] Failed to remove item for service "${key}":`, error);
    }
  },
};
