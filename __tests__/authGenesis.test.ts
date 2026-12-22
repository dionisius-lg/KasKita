import { useAuthStore } from '../src/store/useAuthStore';
import * as supabaseService from '../src/services/supabase';

// Mock dependencies
jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn(),
  setGenericPassword: jest.fn(),
  resetGenericPassword: jest.fn(),
  ACCESSIBLE: {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly',
  },
}));

jest.mock('../src/database', () => ({
  database: {
    get: jest.fn(() => ({
      query: jest.fn(() => ({
        fetchCount: jest.fn().mockResolvedValue(0),
      })),
      find: jest.fn().mockRejectedValue(new Error('Not found')),
      create: jest.fn().mockResolvedValue({}),
    })),
    write: jest.fn(callback => callback()),
  },
}));

describe('Auth & Genesis System (02-FUNCTIONAL-REQ & 07-API-SPEC)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Genesis Detection Logic', () => {
    it('should identify Genesis Mode when remote user count is 0', async () => {
      jest.spyOn(supabaseService.supabase, 'rpc').mockResolvedValueOnce({
        data: 0,
        error: null,
      } as any);

      const isGenesis = await supabaseService.checkIsGenesisMode();
      expect(isGenesis).toBe(true);
    });

    it('should NOT be in Genesis Mode when remote user count > 0', async () => {
      jest.spyOn(supabaseService.supabase, 'rpc').mockResolvedValueOnce({
        data: 2,
        error: null,
      } as any);

      const isGenesis = await supabaseService.checkIsGenesisMode();
      expect(isGenesis).toBe(false);
    });

    it('should default to Login (NOT Genesis) when remote checks fail or offline', async () => {
      jest.spyOn(supabaseService.supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: { message: 'Network error' },
      } as any);

      jest.spyOn(supabaseService.supabase, 'from').mockReturnValueOnce({
        select: jest.fn().mockResolvedValueOnce({
          count: null,
          error: { message: 'Permission denied' },
        }),
      } as any);

      const isGenesis = await supabaseService.checkIsGenesisMode();
      expect(isGenesis).toBe(false);
    });
  });

  describe('useAuthStore Flow', () => {
    it('should initialize and set isGenesis: true when system is fresh', async () => {
      jest.spyOn(supabaseService.supabase.auth, 'getSession').mockResolvedValueOnce({
        data: { session: null },
        error: null,
      } as any);

      jest.spyOn(supabaseService.supabase, 'rpc').mockResolvedValueOnce({
        data: 0,
        error: null,
      } as any);

      await useAuthStore.getState().initializeAuth();

      const state = useAuthStore.getState();
      expect(state.isLoading).toBe(false);
      expect(state.user).toBeNull();
      expect(state.isGenesis).toBe(true);
    });

    it('should successfully register Genesis Admin and update state', async () => {
      const mockUser = {
        id: 'user-admin-uuid-1',
        email: 'admin@kaskita.local',
        user_metadata: { role_type: 'admin' },
      };

      jest.spyOn(supabaseService.supabase.auth, 'signUp').mockResolvedValueOnce({
        data: {
          user: mockUser,
          session: { access_token: 'fake-jwt' },
        },
        error: null,
      } as any);

      jest.spyOn(supabaseService.supabase, 'from').mockReturnValueOnce({
        upsert: jest.fn().mockResolvedValueOnce({ error: null }),
      } as any);

      await useAuthStore.getState().registerGenesis('admin@kaskita.local', 'password123');

      const state = useAuthStore.getState();
      expect(state.isLoading).toBe(false);
      expect(state.user).not.toBeNull();
      expect(state.user?.email).toBe('admin@kaskita.local');
      expect(state.user?.role_type).toBe('admin');
      expect(state.isGenesis).toBe(false);
    });

    it('should handle login and set user state', async () => {
      const mockUser = {
        id: 'user-member-uuid-2',
        email: 'istri@kaskita.local',
        user_metadata: { role_type: 'user' },
      };

      jest.spyOn(supabaseService.supabase.auth, 'signInWithPassword').mockResolvedValueOnce({
        data: {
          user: mockUser,
          session: { access_token: 'member-jwt' },
        },
        error: null,
      } as any);

      jest.spyOn(supabaseService.supabase, 'from').mockReturnValueOnce({
        upsert: jest.fn().mockResolvedValueOnce({ error: null }),
      } as any);

      await useAuthStore.getState().login('istri@kaskita.local', 'secret456');

      const state = useAuthStore.getState();
      expect(state.isLoading).toBe(false);
      expect(state.user?.email).toBe('istri@kaskita.local');
      expect(state.user?.role_type).toBe('user');
    });

    it('should handle request OTP and password reset flow', async () => {
      jest.spyOn(supabaseService.supabase.auth, 'resetPasswordForEmail').mockResolvedValueOnce({
        data: {},
        error: null,
      } as any);

      await useAuthStore.getState().requestOtp('istri@kaskita.local');
      expect(useAuthStore.getState().otpSent).toBe(true);

      jest.spyOn(supabaseService.supabase.auth, 'verifyOtp').mockResolvedValueOnce({
        data: { user: {} },
        error: null,
      } as any);

      jest.spyOn(supabaseService.supabase.auth, 'updateUser').mockResolvedValueOnce({
        data: { user: {} },
        error: null,
      } as any);

      await useAuthStore
        .getState()
        .resetPassword('istri@kaskita.local', '123456', 'newPassword789');

      expect(useAuthStore.getState().otpSent).toBe(false);
    });

    it('should handle logout cleanly', async () => {
      jest.spyOn(supabaseService.supabase.auth, 'signOut').mockResolvedValueOnce({
        error: null,
      } as any);

      jest.spyOn(supabaseService.supabase, 'rpc').mockResolvedValueOnce({
        data: 1,
        error: null,
      } as any);

      await useAuthStore.getState().logout();

      const state = useAuthStore.getState();
      expect(state.user).toBeNull();
      expect(state.session).toBeNull();
      expect(state.isGenesis).toBe(false);
    });
  });

  describe('Password Recovery Deep Link Security', () => {
    it('should reject recovery links without valid scheme or tokens', async () => {
      await expect(
        supabaseService.verifyRecoveryDeepLink('https://evil.example/reset-password')
      ).rejects.toThrow();

      await expect(
        supabaseService.verifyRecoveryDeepLink('kaskita://reset-password')
      ).rejects.toThrow();

      await expect(
        supabaseService.verifyRecoveryDeepLink('kaskita://reset-password#type=signup&access_token=abc&refresh_token=def')
      ).rejects.toThrow();
    });

    it('should verify a valid recovery deep link and allow password update', async () => {
      jest.spyOn(supabaseService.supabase.auth, 'setSession').mockResolvedValueOnce({
        data: {
          session: { user: { id: 'u-1', email: 'admin@kaskita.local' } },
          user: { id: 'u-1', email: 'admin@kaskita.local' },
        },
        error: null,
      } as any);

      const url =
        'kaskita://reset-password#access_token=valid-access&refresh_token=valid-refresh&type=recovery';
      const verified = await useAuthStore.getState().handleRecoveryLink(url);

      expect(verified).toBe(true);
      expect(useAuthStore.getState().recoveryVerified).toBe(true);
      expect(useAuthStore.getState().recoveryEmail).toBe('admin@kaskita.local');
      expect(useAuthStore.getState().user).toBeNull();

      jest.spyOn(supabaseService.supabase.auth, 'updateUser').mockResolvedValueOnce({
        data: { user: { id: 'u-1' } },
        error: null,
      } as any);
      const signOutSpy = jest
        .spyOn(supabaseService.supabase.auth, 'signOut')
        .mockResolvedValueOnce({ error: null } as any);

      await useAuthStore.getState().completePasswordRecovery('newSecurePass123');

      expect(signOutSpy).toHaveBeenCalled();
      expect(useAuthStore.getState().recoveryVerified).toBe(false);
      expect(useAuthStore.getState().recoveryEmail).toBeNull();
    });

    it('should block completePasswordRecovery when recovery link was not verified', async () => {
      useAuthStore.setState({ recoveryVerified: false, recoveryEmail: null });
      await expect(
        useAuthStore.getState().completePasswordRecovery('newSecurePass123')
      ).rejects.toThrow();
    });
  });
});
