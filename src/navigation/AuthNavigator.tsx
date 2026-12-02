import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AuthStackParamList } from './types';
import { GenesisScreen, LoginScreen, OtpScreen } from '../screens/auth';
import { useAuthStore } from '../store/useAuthStore';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export const AuthNavigator: React.FC = () => {
  const isGenesis = useAuthStore(state => state.isGenesis);

  return (
    <Stack.Navigator
      initialRouteName={isGenesis ? 'Genesis' : 'Login'}
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}>
      {isGenesis ? (
        <Stack.Screen name="Genesis" component={GenesisScreen} />
      ) : null}
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Otp" component={OtpScreen} />
    </Stack.Navigator>
  );
};
