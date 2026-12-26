import { create } from 'zustand';

export interface TransactionModalParams {
  editTransactionId?: string;
  type?: 'expense' | 'income';
  amount?: number;
  categoryId?: string;
  walletId?: string;
  note?: string;
  date?: Date;
  imageUrl?: string;
  isExpanded?: boolean;
  reminderId?: string;
}

interface TransactionModalState {
  isOpen: boolean;
  isExpanded: boolean;
  initialParams?: TransactionModalParams;
  openModal: (params?: TransactionModalParams) => void;
  closeModal: () => void;
  setExpanded: (expanded: boolean) => void;
  toggleExpanded: () => void;
}

export const useTransactionModalStore = create<TransactionModalState>((set) => ({
  isOpen: false,
  isExpanded: false,
  initialParams: undefined,

  openModal: (params) =>
    set({
      isOpen: true,
      isExpanded: params?.isExpanded ?? false,
      initialParams: params,
    }),

  closeModal: () =>
    set({
      isOpen: false,
      isExpanded: false,
      initialParams: undefined,
    }),

  setExpanded: (expanded) => set({ isExpanded: expanded }),

  toggleExpanded: () => set((state) => ({ isExpanded: !state.isExpanded })),
}));
