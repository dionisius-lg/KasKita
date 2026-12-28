import { create } from 'zustand';

export interface AlertButton {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

export type AlertVariant = 'success' | 'error' | 'info' | 'confirm';

export interface AlertPayload {
  id: number;
  title: string;
  message?: string;
  buttons?: AlertButton[];
  variant: AlertVariant;
  autoCloseMs: number | null;
}

interface AlertStoreState {
  current: AlertPayload | null;
  showAlert: (
    title: string,
    message?: string,
    buttons?: AlertButton[]
  ) => void;
  dismissAlert: () => void;
}

let nextAlertId = 1;

function inferVariant(
  title: string,
  buttons?: AlertButton[]
): { variant: AlertVariant; autoCloseMs: number | null } {
  if (buttons && buttons.length >= 2) {
    return { variant: 'confirm', autoCloseMs: null };
  }

  const lower = title.toLowerCase();
  const isError =
    lower.includes('gagal') ||
    lower.includes('error') ||
    lower.includes('tidak valid') ||
    lower.includes('perhatian') ||
    lower.includes('offline') ||
    lower.includes('salah') ||
    lower.includes('kedaluwarsa') ||
    lower.includes('sama') ||
    lower.includes('validasi') ||
    lower.includes('pilih') ||
    lower.includes('wajib');

  if (isError) {
    return { variant: 'error', autoCloseMs: 3800 };
  }

  const isSuccess =
    lower.includes('berhasil') ||
    lower.includes('sukses') ||
    lower.includes('tersimpan') ||
    lower.includes('selesai');

  if (isSuccess) {
    return { variant: 'success', autoCloseMs: 2600 };
  }

  return { variant: 'info', autoCloseMs: 3000 };
}

export const useAlertStore = create<AlertStoreState>((set) => ({
  current: null,

  showAlert: (title, message, buttons) => {
    const { variant, autoCloseMs } = inferVariant(title, buttons);
    set({
      current: {
        id: nextAlertId++,
        title,
        message,
        buttons,
        variant,
        autoCloseMs,
      },
    });
  },

  dismissAlert: () => set({ current: null }),
}));

/**
 * Drop-in replacement for React Native's Alert.alert with custom animations,
 * auto-close for notices, and tap-anywhere dismissal.
 */
export const showAlert = (
  title: string,
  message?: string,
  buttons?: AlertButton[]
): void => {
  useAlertStore.getState().showAlert(title, message, buttons);
};

export const AppAlert = {
  alert: showAlert,
};
