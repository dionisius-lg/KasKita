import { Q } from '@nozbe/watermelondb';
import { database } from '../index';
import { Category } from '../models';

export interface CreateCategoryDTO {
  groupName: string;
  name: string;
  type: 'income' | 'expense';
}

export const getCategories = async (
  type?: 'income' | 'expense',
  activeOnly: boolean = true
): Promise<Category[]> => {
  const collection = database.get<Category>('categories');
  const clauses: Q.WhereDescription[] = [];

  if (activeOnly) {
    clauses.push(Q.where('is_active', true));
  }
  if (type) {
    clauses.push(Q.where('type', type));
  }

  return await collection.query(...clauses).fetch();
};

export const getCategoryById = async (id: string): Promise<Category | null> => {
  try {
    return await database.get<Category>('categories').find(id);
  } catch {
    return null;
  }
};

export const createCategory = async (dto: CreateCategoryDTO): Promise<Category> => {
  return await database.write(async () => {
    return await database.get<Category>('categories').create((category) => {
      category.groupName = dto.groupName;
      category.name = dto.name;
      category.type = dto.type;
      category.isActive = true;
    });
  });
};

export const updateCategory = async (
  id: string,
  name: string,
  groupName?: string
): Promise<Category> => {
  return await database.write(async () => {
    const category = await database.get<Category>('categories').find(id);
    await category.update((cat) => {
      cat.name = name;
      if (groupName) cat.groupName = groupName;
    });
    return category;
  });
};

export const deactivateCategory = async (id: string): Promise<void> => {
  await database.write(async () => {
    const category = await database.get<Category>('categories').find(id);
    await category.update((cat) => {
      cat.isActive = false;
    });
  });
};

export const reactivateCategory = async (id: string): Promise<void> => {
  await database.write(async () => {
    const category = await database.get<Category>('categories').find(id);
    await category.update((cat) => {
      cat.isActive = true;
    });
  });
};

export const deleteCategory = async (id: string): Promise<void> => {
  await database.write(async () => {
    const category = await database.get<Category>('categories').find(id);
    await category.markAsDeleted();
  });
};

