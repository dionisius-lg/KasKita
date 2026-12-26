import { Q } from '@nozbe/watermelondb';
import { database } from '../index';
import { Transaction, Wallet, Category } from '../models';
import { supabase } from '../../services/supabase';
import { extractStoragePath } from '../../services/photoService';

export interface CreateTransactionDTO {
  userId: string;
  walletId: string;
  categoryId: string;
  amount: number; // positive number
  date?: Date;
  note?: string;
  imageUrl?: string;
}

export interface TransactionSummary {
  totalExpense: number;
  totalIncome: number;
  count: number;
}

export const TRANSFER_CATEGORY_IDS = {
  OUT: 'cat-transfer-out',
  IN: 'cat-transfer-in',
} as const;

export const isTransferCategory = (categoryId: string): boolean =>
  categoryId === TRANSFER_CATEGORY_IDS.OUT || categoryId === TRANSFER_CATEGORY_IDS.IN;

export interface CreateTransferDTO {
  userId: string;
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  date?: Date;
  note?: string;
}

/**
 * Transfers funds between two wallets atomically without counting toward income or expense totals.
 */
export const createTransfer = async (dto: CreateTransferDTO): Promise<void> => {
  const amount = Math.abs(dto.amount);
  const trxDate = dto.date || new Date();

  if (dto.fromWalletId === dto.toWalletId) {
    throw new Error('Dompet asal dan tujuan tidak boleh sama.');
  }

  await database.write(async () => {
    const catCollection = database.get<Category>('categories');
    const walletCollection = database.get<Wallet>('wallets');
    const trxCollection = database.get<Transaction>('transactions');

    // Ensure system transfer categories exist (kept inactive so they do not appear in user category pickers)
    const ensureTransferCat = async (id: string, name: string, type: 'expense' | 'income') => {
      const existing = await catCollection.find(id).catch(() => null);
      if (!existing) {
        await catCollection.create((c) => {
          c._raw.id = id;
          c.name = name;
          c.groupName = 'Transfer';
          c.type = type;
          c.isActive = false;
        });
      }
    };

    await ensureTransferCat(TRANSFER_CATEGORY_IDS.OUT, 'Transfer Keluar', 'expense');
    await ensureTransferCat(TRANSFER_CATEGORY_IDS.IN, 'Transfer Masuk', 'income');

    const fromWallet = await walletCollection.find(dto.fromWalletId);
    const toWallet = await walletCollection.find(dto.toWalletId);

    await fromWallet.update((w) => {
      w.currentBalance = (w.currentBalance || 0) - amount;
    });
    await toWallet.update((w) => {
      w.currentBalance = (w.currentBalance || 0) + amount;
    });

    const userNote = dto.note?.trim();
    await trxCollection.create((trx) => {
      trx.userId = dto.userId;
      trx.walletId = dto.fromWalletId;
      trx.categoryId = TRANSFER_CATEGORY_IDS.OUT;
      trx.amount = amount;
      trx.date = trxDate;
      trx.note = userNote
        ? `Transfer ke ${toWallet.name}: ${userNote}`
        : `Transfer ke ${toWallet.name}`;
    });

    await trxCollection.create((trx) => {
      trx.userId = dto.userId;
      trx.walletId = dto.toWalletId;
      trx.categoryId = TRANSFER_CATEGORY_IDS.IN;
      trx.amount = amount;
      trx.date = trxDate;
      trx.note = userNote
        ? `Transfer dari ${fromWallet.name}: ${userNote}`
        : `Transfer dari ${fromWallet.name}`;
    });
  });
};

/**
 * Creates a transaction locally in WatermelonDB and updates wallet balance atomically.
 */
export const createTransaction = async (dto: CreateTransactionDTO): Promise<Transaction> => {
  const amount = Math.abs(dto.amount);
  const trxDate = dto.date || new Date();

  return await database.write(async () => {
    // 1. Fetch category to verify type
    const category = await database.get<Category>('categories').find(dto.categoryId);
    const isExpense = category.type === 'expense';

    // 2. Fetch and update wallet balance locally
    const wallet = await database.get<Wallet>('wallets').find(dto.walletId);
    const balanceChange = isExpense ? -amount : amount;
    await wallet.update((w) => {
      w.currentBalance = (w.currentBalance || 0) + balanceChange;
    });

    // 3. Create transaction record
    const newTransaction = await database.get<Transaction>('transactions').create((trx) => {
      trx.userId = dto.userId;
      trx.walletId = dto.walletId;
      trx.categoryId = dto.categoryId;
      trx.amount = isExpense ? amount : amount;
      trx.date = trxDate;
      trx.note = dto.note?.trim() || undefined;
      trx.imageUrl = dto.imageUrl || undefined;
    });

    return newTransaction;
  });
};

export interface UpdateTransactionDTO {
  id: string;
  walletId: string;
  categoryId: string;
  amount: number;
  date: Date;
  note?: string;
  imageUrl?: string;
}

/**
 * Update an existing transaction locally in WatermelonDB and reconcile wallet balances atomically.
 * Disallows changing transaction type (expense <-> income) or editing transfer records.
 * Best-effort cleanup of replaced/removed remote receipt photos in Supabase Storage.
 */
export const updateTransaction = async (dto: UpdateTransactionDTO): Promise<Transaction> => {
  const newAmount = Math.abs(dto.amount);
  let oldImageUrl: string | undefined;

  const updated = await database.write(async () => {
    const trxCollection = database.get<Transaction>('transactions');
    const catCollection = database.get<Category>('categories');
    const walletCollection = database.get<Wallet>('wallets');

    const trx = await trxCollection.find(dto.id);
    if (isTransferCategory(trx.categoryId)) {
      throw new Error('Transaksi transfer tidak dapat diedit.');
    }

    const oldCategory = await catCollection.find(trx.categoryId);
    const newCategory = await catCollection.find(dto.categoryId);
    if (oldCategory.type !== newCategory.type) {
      throw new Error('Tipe transaksi (Pengeluaran/Pemasukan) tidak dapat diubah saat edit.');
    }

    const isExpense = oldCategory.type === 'expense';
    const oldAmount = Math.abs(trx.amount);
    oldImageUrl = trx.imageUrl;

    if (trx.walletId === dto.walletId) {
      const wallet = await walletCollection.find(trx.walletId);
      const oldImpact = isExpense ? -oldAmount : oldAmount;
      const newImpact = isExpense ? -newAmount : newAmount;
      const delta = newImpact - oldImpact;
      if (delta !== 0) {
        await wallet.update((w) => {
          w.currentBalance = (w.currentBalance || 0) + delta;
        });
      }
    } else {
      const oldWallet = await walletCollection.find(trx.walletId);
      const newWallet = await walletCollection.find(dto.walletId);
      await oldWallet.update((w) => {
        w.currentBalance = (w.currentBalance || 0) + (isExpense ? oldAmount : -oldAmount);
      });
      await newWallet.update((w) => {
        w.currentBalance = (w.currentBalance || 0) + (isExpense ? -newAmount : newAmount);
      });
    }

    await trx.update((t) => {
      t.walletId = dto.walletId;
      t.categoryId = dto.categoryId;
      t.amount = newAmount;
      t.date = dto.date;
      t.note = dto.note?.trim() || undefined;
      t.imageUrl = dto.imageUrl || undefined;
    });

    return trx;
  });

  // Best-effort cleanup of replaced/removed remote receipt photo
  if (oldImageUrl && oldImageUrl.startsWith('http') && oldImageUrl !== dto.imageUrl) {
    const oldPath = extractStoragePath(oldImageUrl);
    if (oldPath) {
      supabase.storage
        .from('receipts')
        .remove([oldPath])
        .catch(() => undefined);
    }
  }

  return updated;
};

/**
 * Soft-delete a transaction via WatermelonDB `.markAsDeleted()` and reverse its wallet impact.
 * Never hard-delete records to preserve sync integrity.
 */
export const deleteTransaction = async (transactionId: string): Promise<void> => {
  await database.write(async () => {
    const trx = await database.get<Transaction>('transactions').find(transactionId);
    
    // Find category to know whether it was expense or income
    try {
      const category = await database.get<Category>('categories').find(trx.categoryId);
      const isExpense = category.type === 'expense';

      // Reverse wallet balance
      const wallet = await database.get<Wallet>('wallets').find(trx.walletId);
      const reversal = isExpense ? trx.amount : -trx.amount;
      await wallet.update((w) => {
        w.currentBalance = (w.currentBalance || 0) + reversal;
      });
    } catch {
      // Graceful fallback if wallet/cat is already modified
    }

    // Mark as deleted for sync protocol
    await trx.markAsDeleted();
  });
};

/**
 * Query transactions within a specific date range.
 */
export const getTransactionsInDateRange = async (
  startDate: Date,
  endDate: Date
): Promise<Transaction[]> => {
  const startMs = startDate.getTime();
  const endMs = endDate.getTime();

  return await database
    .get<Transaction>('transactions')
    .query(
      Q.where('date', Q.gte(startMs)),
      Q.where('date', Q.lte(endMs)),
      Q.sortBy('date', Q.desc)
    )
    .fetch();
};

/**
 * Query recent transactions sorted by date descending.
 */
export const getRecentTransactions = async (limit: number = 10): Promise<Transaction[]> => {
  return await database
    .get<Transaction>('transactions')
    .query(Q.sortBy('date', Q.desc), Q.take(limit))
    .fetch();
};

/**
 * Summarize total expense and income in a given date range (e.g. current monthly cycle).
 */
export const getCycleTransactionSummary = async (
  startDate: Date,
  endDate: Date
): Promise<TransactionSummary> => {
  const transactions = await getTransactionsInDateRange(startDate, endDate);
  const categoryCollection = database.get<Category>('categories');

  let totalExpense = 0;
  let totalIncome = 0;

  for (const trx of transactions) {
    if (isTransferCategory(trx.categoryId)) {
      continue;
    }
    try {
      const category = await categoryCollection.find(trx.categoryId);
      if (category.type === 'expense') {
        totalExpense += Math.abs(trx.amount);
      } else {
        totalIncome += Math.abs(trx.amount);
      }
    } catch {
      // Default to expense if missing
      totalExpense += Math.abs(trx.amount);
    }
  }

  return {
    totalExpense,
    totalIncome,
    count: transactions.length,
  };
};
