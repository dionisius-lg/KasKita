import { Model } from '@nozbe/watermelondb';
import { text, field, readonly, date, children } from '@nozbe/watermelondb/decorators';
import type { Query } from '@nozbe/watermelondb';
import type Transaction from './Transaction';

export default class Wallet extends Model {
  static table = 'wallets';

  static associations = {
    transactions: { type: 'has_many' as const, foreignKey: 'wallet_id' },
  };

  @text('name') name!: string;
  @field('is_active') isActive!: boolean;
  @field('current_balance') currentBalance!: number;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  @children('transactions') transactions!: Query<Transaction>;
}
