import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { ENV } from '../config/env';
import { KeychainStorage } from './supabaseStorage';
import { database } from '../database';
import { User, ADMIN_PERMISSIONS } from '../database/models/User';

/**
 * Supabase client configured with Keychain secure native storage.
 */
export const supabase = createClient(ENV.SUPABASE_URL, ENV.SUPABASE_ANON_KEY, {
  auth: {
    storage: KeychainStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export interface AuthUser {
  id: string;
  email: string;
  role_type: 'admin' | 'user';
  permissions?: string;
}

/**
 * Check whether the app is in Genesis Mode (0 users registered).
 * - count === 0: show one-time Admin Register screen (Super Admin).
 * - count > 0: lock authentication to Login only.
 */
export async function checkIsGenesisMode(): Promise<boolean> {
  try {
    // 1. Check local database first: if local users already exist, not genesis
    const usersCollection = database.get<User>('users');
    const localUserCount = await usersCollection.query().fetchCount();
    if (localUserCount > 0) {
      return false;
    }

    // 2. Query remote Supabase RPC get_user_count
    const { data, error } = await supabase.rpc('get_user_count');

    if (error) {
      console.warn('[checkIsGenesisMode] RPC error or offline, fallback checking users table:', error.message);
      // Fallback: Attempt count directly if RPC isn't deployed yet
      const { count, error: tableError } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true });

      if (tableError) {
        // If both failed (e.g. offline with empty local DB), default to genesis mode so setup is possible
        return localUserCount === 0;
      }
      return (count ?? 0) === 0;
    }

    const remoteCount = typeof data === 'number' ? data : Number(data);
    return remoteCount === 0;
  } catch (error) {
    console.error('[checkIsGenesisMode] Exception checking genesis state:', error);
    // Offline fallback with 0 local users
    const usersCollection = database.get<User>('users');
    const localUserCount = await usersCollection.query().fetchCount();
    return localUserCount === 0;
  }
}

/**
 * Register the one-time Genesis Super Admin account.
 */
export async function registerGenesisAdmin(
  email: string,
  password: string
): Promise<{ user: AuthUser; session: any }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        role_type: 'admin',
        permissions: JSON.stringify(ADMIN_PERMISSIONS),
      },
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data.user) {
    throw new Error('Registration failed. No user returned.');
  }

  const authUser: AuthUser = {
    id: data.user.id,
    email: data.user.email || email,
    role_type: 'admin',
    permissions: JSON.stringify(ADMIN_PERMISSIONS),
  };

  // Seed into local WatermelonDB users table immediately so offline works
  try {
    await database.write(async () => {
      const usersCollection = database.get<User>('users');
      const existing = await usersCollection.find(authUser.id).catch(() => null);
      if (!existing) {
        await usersCollection.create(record => {
          record._raw.id = authUser.id;
          record.email = authUser.email;
          record.roleType = 'admin';
          record.rawPermissions = authUser.permissions || JSON.stringify(ADMIN_PERMISSIONS);
        });
      }
    });
  } catch (dbError) {
    console.warn('[registerGenesisAdmin] Local DB save warning:', dbError);
  }

  return { user: authUser, session: data.session };
}

/**
 * Sign in an existing user with email and password.
 */
export async function signInWithEmail(
  email: string,
  password: string
): Promise<{ user: AuthUser; session: any }> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data.user) {
    throw new Error('Sign in failed. No user returned.');
  }

  const role = (data.user.user_metadata?.role_type as 'admin' | 'user') || 'user';
  const permissions = data.user.user_metadata?.permissions || undefined;

  const authUser: AuthUser = {
    id: data.user.id,
    email: data.user.email || email,
    role_type: role,
    permissions,
  };

  // Ensure local DB has the user record
  try {
    await database.write(async () => {
      const usersCollection = database.get<User>('users');
      const existing = await usersCollection.find(authUser.id).catch(() => null);
      if (!existing) {
        await usersCollection.create(record => {
          record._raw.id = authUser.id;
          record.email = authUser.email;
          record.roleType = authUser.role_type;
          record.rawPermissions = authUser.permissions || '';
        });
      }
    });
  } catch (dbErr) {
    console.warn('[signInWithEmail] Local DB sync warning:', dbErr);
  }

  return { user: authUser, session: data.session };
}

/**
 * Request a password reset OTP email.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Verify an OTP code and set a new password.
 */
export async function verifyOtpAndResetPassword(
  email: string,
  token: string,
  newPassword: string
): Promise<void> {
  const { error: otpError } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'recovery',
  });

  if (otpError) {
    throw new Error(otpError.message);
  }

  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    throw new Error(updateError.message);
  }
}

/**
 * Sign out current user
 */
export async function signOutUser(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}
