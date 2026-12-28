/* eslint-disable no-undef */
import 'react-native-gesture-handler/jestSetup';

// Mock react-native-keychain
jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn().mockResolvedValue(null),
  setGenericPassword: jest.fn().mockResolvedValue(true),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
  ACCESSIBLE: {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'AccessibleWhenUnlockedThisDeviceOnly',
  },
}));

// Mock react-native-safe-area-context
jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  return {
    SafeAreaProvider: jest.fn(({ children }) => children),
    SafeAreaConsumer: jest.fn(({ children }) => children(inset)),
    useSafeAreaInsets: jest.fn(() => inset),
    useSafeAreaFrame: jest.fn(() => ({ x: 0, y: 0, width: 390, height: 844 })),
  };
});

// Mock WatermelonDB SQLiteAdapter for Jest environment
jest.mock('@nozbe/watermelondb/adapters/sqlite', () => {
  return jest.fn().mockImplementation(options => ({
    schema: options?.schema || { tables: {} },
    migrations: options?.migrations,
    batch: jest.fn().mockResolvedValue([]),
    find: jest.fn().mockResolvedValue(null),
    query: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue({}),
    destroyPermanently: jest.fn().mockResolvedValue(undefined),
    markAsDeleted: jest.fn().mockResolvedValue(undefined),
    getLocal: jest.fn().mockResolvedValue(undefined),
    setLocal: jest.fn().mockResolvedValue(undefined),
    removeLocal: jest.fn().mockResolvedValue(undefined),
  }));
});

// Mock react-native-image-picker
jest.mock('react-native-image-picker', () => ({
  launchCamera: jest.fn().mockResolvedValue({ assets: [] }),
  launchImageLibrary: jest.fn().mockResolvedValue({ assets: [] }),
}));

// Mock @react-native-community/netinfo
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js')
);

// Mock react-native-reanimated
jest.mock('react-native-reanimated', () => {
  const { Image, View, Text } = require('react-native');
  return {
    __esModule: true,
    default: {
      Image,
      View,
      Text,
      createAnimatedComponent: (Comp) => Comp,
    },
    useSharedValue: (init) => ({ value: init }),
    useAnimatedStyle: () => ({}),
    withTiming: (val) => val,
  };
});

