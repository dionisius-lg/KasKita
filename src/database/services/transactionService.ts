import { Q } from '@nozbe/watermelondb';
import { database } from '../index';
import { Transaction, Wallet, Category } from '../models';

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
