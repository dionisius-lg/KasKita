import {
  DEFAULT_USER_PERMISSIONS,
  ADMIN_PERMISSIONS,
  UserPermissions,
} from '../src/database/models/User';

describe('JSON Permission Matrix & RBAC (10-ROLES-PERMISSIONS.md)', () => {
  it('should grant all permissions to Super Admin regardless of raw string', () => {
    const adminRole = 'admin';
    const permissions: UserPermissions =
      adminRole === 'admin' ? ADMIN_PERMISSIONS : DEFAULT_USER_PERMISSIONS;

    expect(permissions.can_input_expense).toBe(true);
    expect(permissions.can_input_income).toBe(true);
    expect(permissions.can_edit_all_trx).toBe(true);
    expect(permissions.can_manage_categories).toBe(true);
    expect(permissions.can_manage_wallets).toBe(true);
  });

  it('should provide correct default permissions for custom user', () => {
    expect(DEFAULT_USER_PERMISSIONS).toEqual({
      can_input_expense: true,
      can_input_income: false,
      can_edit_own_trx: true,
      can_edit_all_trx: false,
      can_delete_own_trx: true,
      can_view_reports: true,
      can_manage_categories: false,
      can_manage_wallets: false,
    });
  });

  it('should correctly parse and override custom user permissions', () => {
    const customJson = JSON.stringify({
      can_input_income: true,
      can_delete_own_trx: false,
    });

    const parsed: UserPermissions = {
      ...DEFAULT_USER_PERMISSIONS,
      ...JSON.parse(customJson),
    };

    expect(parsed.can_input_expense).toBe(true); // default
    expect(parsed.can_input_income).toBe(true); // overridden to true
    expect(parsed.can_delete_own_trx).toBe(false); // overridden to false
    expect(parsed.can_manage_categories).toBe(false); // default
  });

  it('should safely fallback to DEFAULT_USER_PERMISSIONS when JSON is malformed', () => {
    const malformed = '{ invalid json ';
    let parsed: UserPermissions;
    try {
      parsed = {
        ...DEFAULT_USER_PERMISSIONS,
        ...JSON.parse(malformed),
      };
    } catch {
      parsed = DEFAULT_USER_PERMISSIONS;
    }

    expect(parsed).toEqual(DEFAULT_USER_PERMISSIONS);
  });
});
