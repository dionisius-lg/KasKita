import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthStackParamList } from './types';
import { GenesisScreen, LoginScreen, OtpScreen } from '../screens/auth';
import { useAuthStore } from '../store/useAuthStore';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export const AuthNavigator: React.FC = () => {
  const isGenesis = useAuthStore(state => state.isGenesis);
  const recoveryVerified = useAuthStore(state => state.recoveryVerified);

  const initialRouteName = recoveryVerified
    ? 'Otp'
    : isGenesis
    ? 'Genesis'
    : 'Login';

  return (
    <Stack.Navigator
      key={recoveryVerified ? 'recovery' : 'standard'}
      initialRouteName={initialRouteName}
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}>
      {isGenesis && !recoveryVerified ? (
        <Stack.Screen name="Genesis" component={GenesisScreen} />
      ) : null}
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Otp" component={OtpScreen} />
    </Stack.Navigator>
  );
};
