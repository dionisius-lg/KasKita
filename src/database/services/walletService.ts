import { Q } from '@nozbe/watermelondb';
import { database } from '../index';
import { Wallet, Transaction, Category } from '../models';

export interface CreateWalletDTO {
  name: string;
  initialBalance?: number;
}

export const getWallets = async (activeOnly: boolean = true): Promise<Wallet[]> => {
  const collection = database.get<Wallet>('wallets');
  if (activeOnly) {
    return await collection.query(Q.where('is_active', true)).fetch();
  }
  return await collection.query().fetch();
};

export const getWalletById = async (id: string): Promise<Wallet | null> => {
  try {
    return await database.get<Wallet>('wallets').find(id);
  } catch {
    return null;
  }
};

export const createWallet = async (dto: CreateWalletDTO): Promise<Wallet> => {
  return await database.write(async () => {
    return await database.get<Wallet>('wallets').create((wallet) => {
      wallet.name = dto.name;
      wallet.currentBalance = dto.initialBalance || 0;
      wallet.isActive = true;
    });
  });
};

export const updateWalletName = async (id: string, name: string): Promise<Wallet> => {
  return await database.write(async () => {
    const wallet = await database.get<Wallet>('wallets').find(id);
    await wallet.update((w) => {
      w.name = name;
    });
    return wallet;
  });
};

export const deactivateWallet = async (id: string): Promise<void> => {
  await database.write(async () => {
    const wallet = await database.get<Wallet>('wallets').find(id);
    await wallet.update((w) => {
      w.isActive = false;
    });
  });
};

export const reactivateWallet = async (id: string): Promise<void> => {
  await database.write(async () => {
    const wallet = await database.get<Wallet>('wallets').find(id);
    await wallet.update((w) => {
      w.isActive = true;
    });
  });
};

export const deleteWallet = async (id: string): Promise<void> => {
  await database.write(async () => {
    const wallet = await database.get<Wallet>('wallets').find(id);
    await wallet.markAsDeleted();
  });
};

/**
 * Recalculate a wallet's balance from its full transaction history (eventual consistency).
 */
export const recalculateWalletBalance = async (walletId: string): Promise<number> => {
  const transactions = await database
    .get<Transaction>('transactions')
    .query(Q.where('wallet_id', walletId))
    .fetch();

  const categoryCollection = database.get<Category>('categories');

  let calculatedBalance = 0;

  for (const trx of transactions) {
    try {
      const category = await categoryCollection.find(trx.categoryId);
      if (category.type === 'expense') {
        calculatedBalance -= Math.abs(trx.amount);
      } else {
        calculatedBalance += Math.abs(trx.amount);
      }
    } catch {
      // If category missing, infer from sign of trx.amount
      calculatedBalance += trx.amount;
    }
  }

  // Update in database
  await database.write(async () => {
    const wallet = await database.get<Wallet>('wallets').find(walletId);
    await wallet.update((w) => {
      w.currentBalance = calculatedBalance;
    });
  });

  return calculatedBalance;
};

/**
 * Recalculate balances for all active wallets after every WatermelonDB sync.
 */
export const recalculateAllWalletBalances = async (): Promise<Record<string, number>> => {
  const wallets = await database.get<Wallet>('wallets').query().fetch();
  const results: Record<string, number> = {};

  for (const wallet of wallets) {
    const newBal = await recalculateWalletBalance(wallet.id);
    results[wallet.id] = newBal;
  }

  return results;
};
