import { create } from 'zustand';
import {
  AuthUser,
  checkIsGenesisMode,
  registerGenesisAdmin,
  signInWithEmail,
  requestPasswordReset,
  verifyOtpAndResetPassword,
  verifyRecoveryDeepLink,
  updateRecoveredPassword,
  signOutUser,
  supabase,
} from '../services/supabase';

interface AuthState {
  user: AuthUser | null;
  session: any | null;
  isLoading: boolean;
  isGenesis: boolean | null;
  errorMessage: string | null;
  otpSent: boolean;
  recoveryVerified: boolean;
  recoveryEmail: string | null;

  // Actions
  initializeAuth: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  registerGenesis: (email: string, password: string) => Promise<void>;
  requestOtp: (email: string) => Promise<void>;
  resetPassword: (email: string, token: string, newPassword: string) => Promise<void>;
  handleRecoveryLink: (url: string) => Promise<boolean>;
  completePasswordRecovery: (newPassword: string) => Promise<void>;
  cancelRecovery: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  resetOtpState: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  session: null,
  isLoading: true,
  isGenesis: null,
  errorMessage: null,
  otpSent: false,
  recoveryVerified: false,
  recoveryEmail: null,

  initializeAuth: async () => {
    set({ isLoading: true, errorMessage: null });
    try {
      // 1. Check existing session via Keychain
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        console.warn('[useAuthStore] Get session error:', sessionError.message);
      }

      if (sessionData?.session?.user) {
        const u = sessionData.session.user;
        const role = (u.user_metadata?.role_type as 'admin' | 'user') || 'user';
        const permissions = u.user_metadata?.permissions || undefined;

        set({
          user: {
            id: u.id,
            email: u.email || '',
            role_type: role,
            permissions,
          },
          session: sessionData.session,
          isGenesis: false,
          isLoading: false,
        });
        return;
      }

      // 2. No session: check if Genesis registration is required
      const genesis = await checkIsGenesisMode();
      set({
        user: null,
        session: null,
        isGenesis: genesis,
        isLoading: false,
      });
    } catch (error: any) {
      console.error('[useAuthStore] Initialization failed:', error);
      // Fallback: Default to checking genesis mode
      const genesis = await checkIsGenesisMode().catch(() => false);
      set({
        user: null,
        session: null,
        isGenesis: genesis,
        isLoading: false,
        errorMessage: error?.message || 'Gagal memuat sesi autentikasi.',
      });
    }
  },

  login: async (email: string, password: string) => {
    set({ isLoading: true, errorMessage: null });
    try {
      const { user, session } = await signInWithEmail(email, password);
      set({
        user,
        session,
        isGenesis: false,
        isLoading: false,
        errorMessage: null,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        errorMessage: error?.message || 'Login gagal. Periksa email dan password.',
      });
      throw error;
    }
  },

  registerGenesis: async (email: string, password: string) => {
    set({ isLoading: true, errorMessage: null });
    try {
      const { user, session } = await registerGenesisAdmin(email, password);
      set({
        user,
        session,
        isGenesis: false,
        isLoading: false,
        errorMessage: null,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        errorMessage: error?.message || 'Pendaftaran Genesis gagal.',
      });
      throw error;
    }
  },

  requestOtp: async (email: string) => {
    set({ isLoading: true, errorMessage: null });
    try {
      await requestPasswordReset(email);
      set({
        isLoading: false,
        otpSent: true,
        errorMessage: null,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        errorMessage: error?.message || 'Gagal mengirim kode OTP.',
      });
      throw error;
    }
  },

  resetPassword: async (email: string, token: string, newPassword: string) => {
    set({ isLoading: true, errorMessage: null });
    try {
      await verifyOtpAndResetPassword(email, token, newPassword);
      set({
        isLoading: false,
        otpSent: false,
        errorMessage: null,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        errorMessage: error?.message || 'Gagal mereset password dengan OTP.',
      });
      throw error;
    }
  },

  handleRecoveryLink: async (url: string) => {
    set({ isLoading: true, errorMessage: null });
    try {
      const { email } = await verifyRecoveryDeepLink(url);
      set({
        user: null,
        session: null,
        isGenesis: false,
        recoveryVerified: true,
        recoveryEmail: email,
        otpSent: false,
        isLoading: false,
        errorMessage: null,
      });
      return true;
    } catch (error: any) {
      set({
        recoveryVerified: false,
        recoveryEmail: null,
        isLoading: false,
        errorMessage: error?.message || 'Link reset password tidak valid atau sudah kedaluwarsa.',
      });
      return false;
    }
  },

  completePasswordRecovery: async (newPassword: string) => {
    if (!get().recoveryVerified) {
      const msg = 'Sesi verifikasi reset password tidak ditemukan. Silakan buka link dari email kembali.';
      set({ errorMessage: msg });
      throw new Error(msg);
    }

    set({ isLoading: true, errorMessage: null });
    try {
      await updateRecoveredPassword(newPassword);
      set({
        user: null,
        session: null,
        recoveryVerified: false,
        recoveryEmail: null,
        otpSent: false,
        isLoading: false,
        errorMessage: null,
      });
    } catch (error: any) {
      set({
        isLoading: false,
        errorMessage: error?.message || 'Gagal memperbarui password baru.',
      });
      throw error;
    }
  },

  cancelRecovery: async () => {
    const wasRecovery = get().recoveryVerified;
    set({
      recoveryVerified: false,
      recoveryEmail: null,
      otpSent: false,
      errorMessage: null,
    });
    if (wasRecovery) {
      try {
        await signOutUser();
      } catch {
        // Ignore sign-out errors when cancelling a temporary recovery session
      }
    }
  },

  logout: async () => {
    set({ isLoading: true, errorMessage: null });
    try {
      await signOutUser();
    } catch (e) {
      console.warn('[useAuthStore] Sign out error:', e);
    }
    const genesis = await checkIsGenesisMode().catch(() => false);
    set({
      user: null,
      session: null,
      isGenesis: genesis,
      isLoading: false,
      errorMessage: null,
      otpSent: false,
    });
  },

  clearError: () => set({ errorMessage: null }),
  resetOtpState: () => set({ otpSent: false }),
}));
