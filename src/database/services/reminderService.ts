import { Q } from '@nozbe/watermelondb';
import { database } from '../index';
import Reminder from '../models/Reminder';

export interface CreateReminderDTO {
  title: string;
  amount?: number;
  dueDate: number; // 1 - 31
}

export interface UpdateReminderDTO {
  title?: string;
  amount?: number;
  dueDate?: number;
}

export const getReminders = async (activeOnly: boolean = true): Promise<Reminder[]> => {
  const collection = database.get<Reminder>('reminders');
  if (activeOnly) {
    return await collection.query(Q.where('is_active', true)).fetch();
  }
  return await collection.query().fetch();
};

export const getUnresolvedReminders = async (
  currentYearMonth: string
): Promise<Reminder[]> => {
  const activeReminders = await getReminders(true);
  return activeReminders.filter((r) => !r.isResolvedForMonth(currentYearMonth));
};

export const createReminder = async (dto: CreateReminderDTO): Promise<Reminder> => {
  return await database.write(async () => {
    return await database.get<Reminder>('reminders').create((reminder) => {
      reminder.title = dto.title.trim();
      reminder.amount = dto.amount || 0;
      reminder.dueDate = Math.min(31, Math.max(1, dto.dueDate));
      reminder.isActive = true;
      reminder.lastResolvedMonth = '';
    });
  });
};

export const updateReminder = async (
  id: string,
  dto: UpdateReminderDTO
): Promise<Reminder> => {
  return await database.write(async () => {
    const reminder = await database.get<Reminder>('reminders').find(id);
    await reminder.update((r) => {
      if (dto.title !== undefined) r.title = dto.title.trim();
      if (dto.amount !== undefined) r.amount = dto.amount;
      if (dto.dueDate !== undefined) {
        r.dueDate = Math.min(31, Math.max(1, dto.dueDate));
      }
    });
    return reminder;
  });
};

export const deactivateReminder = async (id: string): Promise<void> => {
  await database.write(async () => {
    const reminder = await database.get<Reminder>('reminders').find(id);
    await reminder.update((r) => {
      r.isActive = false;
    });
  });
};

export const reactivateReminder = async (id: string): Promise<void> => {
  await database.write(async () => {
    const reminder = await database.get<Reminder>('reminders').find(id);
    await reminder.update((r) => {
      r.isActive = true;
    });
  });
};

export const deleteReminder = async (id: string): Promise<void> => {
  await database.write(async () => {
    const reminder = await database.get<Reminder>('reminders').find(id);
    await reminder.markAsDeleted();
  });
};

export const resolveReminderForMonth = async (
  id: string,
  currentYearMonth: string
): Promise<void> => {
  await database.write(async () => {
    const reminder = await database.get<Reminder>('reminders').find(id);
    await reminder.update((r) => {
      r.lastResolvedMonth = currentYearMonth;
    });
  });
};

export const unresolveReminderForMonth = async (id: string): Promise<void> => {
  await database.write(async () => {
    const reminder = await database.get<Reminder>('reminders').find(id);
    await reminder.update((r) => {
      r.lastResolvedMonth = '';
    });
  });
};
