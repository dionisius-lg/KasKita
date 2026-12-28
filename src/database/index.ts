import { Database } from '@nozbe/watermelondb';
import SQLiteAdapter from '@nozbe/watermelondb/adapters/sqlite';
import { schema } from './schema';
import { migrations } from './migrations';
import { User, Wallet, Category, Transaction, Reminder, HouseholdSettings } from './models';

const adapter = new SQLiteAdapter({
  schema,
  migrations,
  jsi: true,
  onSetUpError: (error: Error) => {
    console.error('WatermelonDB setup error:', error);
  },
});

export const database = new Database({
  adapter,
  modelClasses: [User, Wallet, Category, Transaction, Reminder, HouseholdSettings],
});

export * from './models';
export * from './services';
export * from './seed';
export { schema } from './schema';

