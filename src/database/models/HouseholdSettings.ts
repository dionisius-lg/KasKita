import { Model } from '@nozbe/watermelondb';
import { field, readonly, date } from '@nozbe/watermelondb/decorators';

export default class HouseholdSettings extends Model {
  static table = 'household_settings';

  @field('target_budget') targetBudget!: number;
  @field('cutoff_day') cutoffDay!: number;

  @readonly @date('created_at') createdAt!: Date;
  @readonly @date('updated_at') updatedAt!: Date;
}
