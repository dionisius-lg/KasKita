import { Database } from '@nozbe/watermelondb';
import { Category, Wallet, Reminder } from './models';

export const SEED_CATEGORIES = [
  { id: 'cat-makan', groupName: 'Kebutuhan', name: 'Makanan & Minuman', type: 'expense' as const },
  { id: 'cat-belanja', groupName: 'Kebutuhan', name: 'Belanja Harian', type: 'expense' as const },
  { id: 'cat-transport', groupName: 'Kebutuhan', name: 'Transportasi', type: 'expense' as const },
  { id: 'cat-tagihan', groupName: 'Kewajiban', name: 'Tagihan & Utilitas', type: 'expense' as const },
  { id: 'cat-istri', groupName: 'Keluarga', name: 'Jatah Istri', type: 'expense' as const },
  { id: 'cat-tabungan', groupName: 'Masa Depan', name: 'Tabungan & Investasi', type: 'expense' as const },
  { id: 'cat-hiburan', groupName: 'Keinginan', name: 'Hiburan & Liburan', type: 'expense' as const },
  { id: 'cat-kesehatan', groupName: 'Kebutuhan', name: 'Kesehatan', type: 'expense' as const },
  { id: 'cat-gaji', groupName: 'Pemasukan Tetap', name: 'Gaji Bulanan', type: 'income' as const },
  { id: 'cat-bonus', groupName: 'Pemasukan Tambahan', name: 'Bonus & THR', type: 'income' as const },
  { id: 'cat-lain', groupName: 'Pemasukan Tambahan', name: 'Pemasukan Lainnya', type: 'income' as const },
];

export const SEED_WALLETS = [
  { id: 'w-bca', name: 'Rekening Utama (BCA)', initialBalance: 15400000 },
  { id: 'w-cash', name: 'Dompet Tunai', initialBalance: 750000 },
  { id: 'w-ewallet', name: 'E-Wallet (GoPay)', initialBalance: 350000 },
];

/**
 * Seed initial default master categories and wallets if empty.
 */
export const seedInitialDatabase = async (database: Database): Promise<void> => {
  try {
    const categoryCollection = database.get<Category>('categories');
    const existingCatsCount = await categoryCollection.query().fetchCount();

    const walletCollection = database.get<Wallet>('wallets');
    const existingWalletsCount = await walletCollection.query().fetchCount();

    const reminderCollection = database.get<Reminder>('reminders');
    const existingRemindersCount = await reminderCollection.query().fetchCount();

    if (existingCatsCount === 0 || existingWalletsCount === 0 || existingRemindersCount === 0) {
      await database.write(async () => {
        // Seed Categories
        if (existingCatsCount === 0) {
          for (const item of SEED_CATEGORIES) {
            await categoryCollection.create((cat) => {
              cat._raw.id = item.id;
              cat.groupName = item.groupName;
              cat.name = item.name;
              cat.type = item.type;
              cat.isActive = true;
            });
          }
        }

        // Seed Wallets
        if (existingWalletsCount === 0) {
          for (const item of SEED_WALLETS) {
            await walletCollection.create((w) => {
              w._raw.id = item.id;
              w.name = item.name;
              w.currentBalance = item.initialBalance;
              w.isActive = true;
            });
          }
        }

        // Seed Default Reminder
        if (existingRemindersCount === 0) {
          await reminderCollection.create((r) => {
            r._raw.id = 'rem-pln';
            r.title = 'Listrik PLN';
            r.amount = 450000;
            r.dueDate = 20;
            r.isActive = true;
            r.lastResolvedMonth = '';
          });
        }
      });
    }
  } catch (error) {
    console.warn('Database seed check warning:', error);
  }
};
