import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useColorScheme,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing } from '../theme';
import {
  BellIcon,
  SyncSuccessIcon,
  SyncingIcon,
  SyncOfflineIcon,
} from './Icons';

export type SyncState = 'synced' | 'syncing' | 'offline';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  syncState?: SyncState;
  hasUnresolvedReminders?: boolean;
  onSyncPress?: () => void;
  onReminderPress?: () => void;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  subtitle,
  syncState = 'synced',
  hasUnresolvedReminders = false,
  onSyncPress,
  onReminderPress,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const renderSyncIcon = () => {
    switch (syncState) {
      case 'syncing':
        return <SyncingIcon color={themeColors.warning} size={22} />;
      case 'offline':
        return <SyncOfflineIcon color={themeColors.textSecondary} size={22} />;
      case 'synced':
      default:
        return <SyncSuccessIcon color={themeColors.success} size={22} />;
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: themeColors.surface,
          borderBottomColor: themeColors.border,
          paddingTop: insets.top > 0 ? insets.top + Spacing.xs : Spacing.sm,
        },
      ]}>
      {/* Title & Subtitle */}
      <View style={styles.titleContainer}>
        <Text style={[styles.title, { color: themeColors.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: themeColors.textSecondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {/* Action Icons */}
      <View style={styles.actionsContainer}>
        {/* Sync Status Button */}
        <TouchableOpacity
          style={styles.iconButton}
          onPress={onSyncPress}
          activeOpacity={0.7}
          accessibilityLabel={`Status Sinkronisasi: ${syncState}`}>
          {renderSyncIcon()}
        </TouchableOpacity>

        {/* Reminder Bell */}
        <TouchableOpacity
          style={styles.iconButton}
          onPress={onReminderPress}
          activeOpacity={0.7}
          accessibilityLabel="Pengingat Tagihan">
          <BellIcon color={themeColors.text} size={22} />
          {hasUnresolvedReminders ? <View style={styles.redBadge} /> : null}
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  actionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  iconButton: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  redBadge: {
    position: 'absolute',
    top: 10,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
});
