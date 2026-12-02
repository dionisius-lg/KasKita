import { Model } from '@nozbe/watermelondb';
import { text, field, readonly, date, relation } from '@nozbe/watermelondb/decorators';
import type { Relation } from '@nozbe/watermelondb';
import type User from './User';
import type Wallet from './Wallet';
import type Category from './Category';

export default class Transaction extends Model {
  static table = 'transactions';

  static associations = {
    users: { type: 'belongs_to' as const, key: 'user_id' },
    wallets: { type: 'belongs_to' as const, key: 'wallet_id' },
    categories: { type: 'belongs_to' as const, key: 'category_id' },
  };

  @text('user_id') userId!: string;
  @text('wallet_id') walletId!: string;
  @text('category_id') categoryId!: string;
  @field('amount') amount!: number;
  @date('date') date!: Date;
  @text('note') note?: string;
  @text('image_url') imageUrl?: string;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  @relation('users', 'user_id') user!: Relation<User>;
  @relation('wallets', 'wallet_id') wallet!: Relation<Wallet>;
  @relation('categories', 'category_id') category!: Relation<Category>;
}
