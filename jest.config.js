module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['./jest.setup.js'],
  transformIgnorePatterns: [
    'node_modules[\\\\/](?!((jest-)?react-native|@react-native(-community)?|react-native-url-polyfill|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-keychain|@nozbe|react-native-gesture-handler)[\\\\/])',
  ],
};
