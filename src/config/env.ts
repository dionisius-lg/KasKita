import { SUPABASE_URL as ENV_SUPABASE_URL, SUPABASE_ANON_KEY as ENV_SUPABASE_ANON_KEY } from '@env';

/**
 * Application environment configuration loaded from `.env`.
 */

export const ENV = {
  SUPABASE_URL: ENV_SUPABASE_URL || '',
  SUPABASE_ANON_KEY: ENV_SUPABASE_ANON_KEY || '',
};
