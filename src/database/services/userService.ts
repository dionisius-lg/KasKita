import { database } from '../index';
import { User, UserPermissions, DEFAULT_USER_PERMISSIONS, ADMIN_PERMISSIONS } from '../models/User';

export const getUsers = async (): Promise<User[]> => {
  return await database.get<User>('users').query().fetch();
};

export const getUserById = async (id: string): Promise<User | null> => {
  try {
    return await database.get<User>('users').find(id);
  } catch {
    return null;
  }
};

export interface CreateUserDTO {
  email: string;
  roleType: 'admin' | 'user';
  permissions?: Partial<UserPermissions>;
}

export const createUser = async (dto: CreateUserDTO): Promise<User> => {
  return await database.write(async () => {
    const defaultPerms = dto.roleType === 'admin' ? ADMIN_PERMISSIONS : DEFAULT_USER_PERMISSIONS;
    const finalPerms = { ...defaultPerms, ...(dto.permissions || {}) };

    return await database.get<User>('users').create((user) => {
      user.email = dto.email.trim();
      user.roleType = dto.roleType;
      user.rawPermissions = JSON.stringify(finalPerms);
    });
  });
};

export const updateUser = async (
  id: string,
  roleType?: 'admin' | 'user',
  permissions?: Partial<UserPermissions>
): Promise<User> => {
  return await database.write(async () => {
    const user = await database.get<User>('users').find(id);
    await user.update((u) => {
      if (roleType) {
        u.roleType = roleType;
      }
      if (permissions) {
        const current = u.parsedPermissions;
        u.rawPermissions = JSON.stringify({ ...current, ...permissions });
      }
    });
    return user;
  });
};

export const deleteUser = async (id: string): Promise<void> => {
  await database.write(async () => {
    const user = await database.get<User>('users').find(id);
    await user.markAsDeleted();
  });
};
