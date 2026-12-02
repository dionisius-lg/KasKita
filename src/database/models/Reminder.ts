import { Model } from '@nozbe/watermelondb';
import { text, field, readonly, date } from '@nozbe/watermelondb/decorators';

export default class Reminder extends Model {
  static table = 'reminders';

  @text('title') title!: string;
  @field('amount') amount?: number;
  @field('due_date') dueDate!: number; // 1 - 31
  @field('is_active') isActive!: boolean;
  @text('last_resolved_month') lastResolvedMonth!: string; // e.g. '2026-09'

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;

  /**
   * Check if this reminder is resolved for the given month (e.g. '2026-09')
   */
  isResolvedForMonth(yearMonth: string): boolean {
    return this.lastResolvedMonth === yearMonth;
  }
}
