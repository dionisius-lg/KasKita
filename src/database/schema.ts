import { appSchema, tableSchema } from '@nozbe/watermelondb';

export const schema = appSchema({
  version: 2,
  tables: [
    tableSchema({
      name: 'users',
      columns: [
        { name: 'email', type: 'string' },
        { name: 'role_type', type: 'string' }, // 'admin' | 'user'
        { name: 'permissions', type: 'string' }, // stringified JSON
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'wallets',
      columns: [
        { name: 'name', type: 'string' },
        { name: 'is_active', type: 'boolean' },
        { name: 'current_balance', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'categories',
      columns: [
        { name: 'group_name', type: 'string' },
        { name: 'name', type: 'string' },
        { name: 'type', type: 'string' }, // 'income' | 'expense'
        { name: 'is_active', type: 'boolean' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'transactions',
      columns: [
        { name: 'user_id', type: 'string', isIndexed: true },
        { name: 'wallet_id', type: 'string', isIndexed: true },
        { name: 'category_id', type: 'string', isIndexed: true },
        { name: 'amount', type: 'number' },
        { name: 'date', type: 'number', isIndexed: true }, // epoch timestamp (ms), supports backdate
        { name: 'note', type: 'string', isOptional: true },
        { name: 'image_url', type: 'string', isOptional: true },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'reminders',
      columns: [
        { name: 'title', type: 'string' },
        { name: 'amount', type: 'number', isOptional: true },
        { name: 'due_date', type: 'number' }, // 1 - 31
        { name: 'is_active', type: 'boolean' },
        { name: 'last_resolved_month', type: 'string' }, // e.g. '2026-09'
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
    tableSchema({
      name: 'household_settings',
      columns: [
        { name: 'target_budget', type: 'number' },
        { name: 'cutoff_day', type: 'number' },
        { name: 'created_at', type: 'number' },
        { name: 'updated_at', type: 'number' },
      ],
    }),
  ],
});
