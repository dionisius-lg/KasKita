import { Model } from '@nozbe/watermelondb';
import { text, readonly, date, children } from '@nozbe/watermelondb/decorators';
import type { Query } from '@nozbe/watermelondb';
import type Transaction from './Transaction';

export interface UserPermissions {
  can_input_expense: boolean;
  can_input_income: boolean;
  can_edit_own_trx: boolean;
  can_edit_all_trx: boolean;
  can_delete_own_trx: boolean;
  can_view_reports: boolean;
  can_manage_categories: boolean;
  can_manage_wallets: boolean;
}

export const DEFAULT_USER_PERMISSIONS: UserPermissions = {
  can_input_expense: true,
  can_input_income: false,
  can_edit_own_trx: true,
  can_edit_all_trx: false,
  can_delete_own_trx: true,
  can_view_reports: true,
  can_manage_categories: false,
  can_manage_wallets: false,
};

export const ADMIN_PERMISSIONS: UserPermissions = {
  can_input_expense: true,
  can_input_income: true,
  can_edit_own_trx: true,
  can_edit_all_trx: true,
  can_delete_own_trx: true,
  can_view_reports: true,
  can_manage_categories: true,
  can_manage_wallets: true,
};

export class User extends Model {
  static table = 'users';

  static associations = {
    transactions: { type: 'has_many' as const, foreignKey: 'user_id' },
  };

  @text('email') email!: string;
  @text('role_type') roleType!: 'admin' | 'user';
  @text('permissions') rawPermissions!: string;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  @children('transactions') transactions!: Query<Transaction>;

  get parsedPermissions(): UserPermissions {
    if (this.roleType === 'admin') {
      return ADMIN_PERMISSIONS;
    }
    try {
      return {
        ...DEFAULT_USER_PERMISSIONS,
        ...JSON.parse(this.rawPermissions || '{}'),
      };
    } catch {
      return DEFAULT_USER_PERMISSIONS;
    }
  }

  get isAdmin(): boolean {
    return this.roleType === 'admin';
  }
}

export default User;
