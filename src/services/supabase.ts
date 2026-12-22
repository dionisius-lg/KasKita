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
        // Default to Login when remote check fails so fresh installs are not forced into Genesis registration
        return false;
      }
      return (count ?? 0) === 0;
    }

    const remoteCount = typeof data === 'number' ? data : Number(data);
    return remoteCount === 0;
  } catch (error) {
    console.error('[checkIsGenesisMode] Exception checking genesis state:', error);
    // Default to Login on unexpected errors or offline state
    return false;
  }
}

/**
 * Best-effort mirror of the authenticated user into public.users.
 * Ensures remote user records exist even if the auth trigger is not deployed yet.
 */
async function syncUserToRemoteProfile(authUser: AuthUser): Promise<void> {
  try {
    let parsedPermissions: Record<string, boolean> = {};
    if (authUser.permissions) {
      try {
        parsedPermissions = JSON.parse(authUser.permissions);
      } catch {
        parsedPermissions = {};
      }
    }

    const { error } = await supabase.from('users').upsert(
      {
        id: authUser.id,
        email: authUser.email,
        role_type: authUser.role_type,
        permissions: parsedPermissions,
      },
      { onConflict: 'id' }
    );

    if (error) {
      console.warn('[syncUserToRemoteProfile] Remote upsert warning:', error.message);
    }
  } catch (err) {
    console.warn('[syncUserToRemoteProfile] Remote upsert exception:', err);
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

  // Mirror admin record into public.users so other devices detect existing accounts
  await syncUserToRemoteProfile(authUser);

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

  // Mirror user record into public.users (backfills accounts created before the DB trigger)
  await syncUserToRemoteProfile(authUser);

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

export const RESET_PASSWORD_REDIRECT_URL = 'kaskita://reset-password';

/**
 * Parse query and hash parameters from a deep link URL without relying on full URL.searchParams support in RN.
 */
export function parseDeepLinkParams(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const extract = (segment: string) => {
    if (!segment) return;
    for (const pair of segment.split('&')) {
      const eqIndex = pair.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = decodeURIComponent(pair.slice(0, eqIndex));
      const value = decodeURIComponent(pair.slice(eqIndex + 1).replace(/\+/g, ' '));
      params[key] = value;
    }
  };

  const hashIndex = url.indexOf('#');
  const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const hashPart = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const queryIndex = withoutHash.indexOf('?');
  const queryPart = queryIndex >= 0 ? withoutHash.slice(queryIndex + 1) : '';

  extract(queryPart);
  extract(hashPart);
  return params;
}

/**
 * Request a password reset email configured to redirect back to the app via deep link.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: RESET_PASSWORD_REDIRECT_URL,
  });
  if (error) {
    throw new Error(error.message);
  }
}

/**
 * Verify a password recovery deep link and establish a temporary verified session.
 * Rejects tampered, expired, or non-recovery links.
 */
export async function verifyRecoveryDeepLink(url: string): Promise<{ email: string }> {
  if (!url || !url.startsWith(RESET_PASSWORD_REDIRECT_URL)) {
    throw new Error('Link reset password tidak valid.');
  }

  const params = parseDeepLinkParams(url);

  if (params.error_description || params.error) {
    throw new Error(
      params.error_description || 'Link reset password sudah kedaluwarsa atau tidak valid.'
    );
  }

  // PKCE flow: ?code=...
  if (params.code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error || !data.session?.user) {
      throw new Error(error?.message || 'Verifikasi link reset password gagal.');
    }
    return { email: data.session.user.email || '' };
  }

  // Token hash flow: ?token_hash=...&type=recovery
  if (params.token_hash && params.type === 'recovery') {
    const { data, error } = await supabase.auth.verifyOtp({
      type: 'recovery',
      token_hash: params.token_hash,
    });
    if (error || !data.user) {
      throw new Error(error?.message || 'Link reset password sudah kedaluwarsa atau tidak valid.');
    }
    return { email: data.user.email || '' };
  }

  // Implicit recovery flow: #access_token=...&refresh_token=...&type=recovery
  if (params.type === 'recovery' && params.access_token && params.refresh_token) {
    const { data, error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (error || !data.session?.user) {
      throw new Error(error?.message || 'Link reset password sudah kedaluwarsa atau tidak valid.');
    }
    return { email: data.session.user.email || '' };
  }

  throw new Error('Token verifikasi reset password tidak ditemukan atau tidak valid.');
}

/**
 * Update password for the currently verified recovery session, then sign out immediately.
 */
export async function updateRecoveredPassword(newPassword: string): Promise<void> {
  const { error: updateError } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (updateError) {
    throw new Error(updateError.message);
  }

  // End temporary recovery session so user signs in fresh with the new password
  await supabase.auth.signOut().catch(() => undefined);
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
