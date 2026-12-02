import { Model } from '@nozbe/watermelondb';
import { text, field, readonly, date, children } from '@nozbe/watermelondb/decorators';
import type { Query } from '@nozbe/watermelondb';
import type Transaction from './Transaction';

export default class Category extends Model {
  static table = 'categories';

  static associations = {
    transactions: { type: 'has_many' as const, foreignKey: 'category_id' },
  };

  @text('group_name') groupName!: string;
  @text('name') name!: string;
  @text('type') type!: 'income' | 'expense';
  @field('is_active') isActive!: boolean;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  @children('transactions') transactions!: Query<Transaction>;
}
