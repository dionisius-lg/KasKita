import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  useColorScheme,
  Alert,
} from 'react-native';
import {
  createBottomTabNavigator,
  BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { MainTabParamList } from './types';
import {
  DashboardScreen,
  HistoryScreen,
  ReportsScreen,
  SettingsScreen,
} from '../screens/main';
import {
  HomeIcon,
  HistoryIcon,
  ReportsIcon,
  SettingsIcon,
  PlusIcon,
} from '../components/Icons';
import { Colors, Spacing } from '../theme';
import { useTransactionModalStore } from '../store/useTransactionModalStore';
import { TransactionBottomSheet } from '../components/TransactionBottomSheet';
import { useBackgroundSync } from '../hooks';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const Tab = createBottomTabNavigator<MainTabParamList>();

// Custom Bottom Tab Bar with elevated central FAB button
const CustomTabBar: React.FC<BottomTabBarProps> = ({
  state,
  descriptors,
  navigation,
}) => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;
  const { openModal } = useTransactionModalStore();

  const handleFabPress = () => {
    openModal();
  };

  const renderTabItem = (index: number) => {
    const route = state.routes[index];
    const { options } = descriptors[route.key];
    const isFocused = state.index === index;

    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });

      if (!isFocused && !event.defaultPrevented) {
        navigation.navigate(route.name);
      }
    };

    const color = isFocused ? themeColors.primary : themeColors.textSecondary;

    const renderIcon = () => {
      switch (route.name) {
        case 'Dashboard':
          return <HomeIcon color={color} size={22} />;
        case 'History':
          return <HistoryIcon color={color} size={22} />;
        case 'Reports':
          return <ReportsIcon color={color} size={22} />;
        case 'Settings':
          return <SettingsIcon color={color} size={22} />;
        default:
          return null;
      }
    };

    const label =
      options.tabBarLabel !== undefined
        ? options.tabBarLabel
        : options.title !== undefined
        ? options.title
        : route.name;

    return (
      <TouchableOpacity
        key={route.key}
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        accessibilityLabel={options.tabBarAccessibilityLabel}
        testID={options.tabBarButtonTestID}
        onPress={onPress}
        style={styles.tabButton}>
        {renderIcon()}
        <Text style={[styles.tabLabel, { color }]}>{String(label)}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View
      style={[
        styles.tabBarContainer,
        {
          backgroundColor: themeColors.surface,
          borderTopColor: themeColors.border,
          height: 64 + insets.bottom,
          paddingBottom: insets.bottom,
        },
      ]}>
      {/* Tab 1: Dashboard */}
      {renderTabItem(0)}

      {/* Tab 2: History */}
      {renderTabItem(1)}

      {/* Elevated Center FAB Button */}
      <View style={styles.fabWrapper}>
        <TouchableOpacity
          onPress={handleFabPress}
          activeOpacity={0.85}
          style={[styles.fabButton, { backgroundColor: themeColors.primary }]}
          accessibilityLabel="Tambah Transaksi Baru">
          <PlusIcon color="#FFFFFF" size={28} />
        </TouchableOpacity>
      </View>

      {/* Tab 3: Reports */}
      {renderTabItem(2)}

      {/* Tab 4: Settings */}
      {renderTabItem(3)}
    </View>
  );
};

export const MainTabNavigator: React.FC = () => {
  useBackgroundSync();

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        tabBar={props => <CustomTabBar {...props} />}
        screenOptions={{ headerShown: false }}>
        <Tab.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{ tabBarLabel: 'Beranda' }}
        />
        <Tab.Screen
          name="History"
          component={HistoryScreen}
          options={{ tabBarLabel: 'Riwayat' }}
        />
        <Tab.Screen
          name="Reports"
          component={ReportsScreen}
          options={{ tabBarLabel: 'Laporan' }}
        />
        <Tab.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ tabBarLabel: 'Pengaturan' }}
        />
      </Tab.Navigator>
      <TransactionBottomSheet />
    </View>
  );
};

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: 'row',
    height: 64,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: Spacing.xs,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  tabButton: {
    flex: 1,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
  },
  fabWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: 'center',
    alignItems: 'center',
    top: -14, // Slightly elevated above the tab bar
    elevation: 6,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
});
