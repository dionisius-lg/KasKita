import React from 'react';
import { StatusBar, useColorScheme, LogBox } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { RootNavigator } from './src/navigation/RootNavigator';
import { CustomAlertModal } from './src/components/CustomAlertModal';

// Ignore non-fatal sync diagnostic notices in development
LogBox.ignoreLogs([
  'Diagnostic error: [Sync]',
  '[Sync] Server wants client to create record',
]);

function App(): React.JSX.Element {
  const isDarkMode = useColorScheme() === 'dark';

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
        <NavigationContainer>
          <RootNavigator />
        </NavigationContainer>
        <CustomAlertModal />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default App;
