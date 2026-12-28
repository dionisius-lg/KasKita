import React, { useEffect } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  useColorScheme,
  Linking,
} from 'react-native';
import { AppAlert as Alert } from '../store/useAlertStore';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from './types';
import { AuthNavigator } from './AuthNavigator';
import { MainTabNavigator } from './MainTabNavigator';
import { useAuthStore } from '../store/useAuthStore';
import { RESET_PASSWORD_REDIRECT_URL } from '../services/supabase';
import { Colors } from '../theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const RootNavigator: React.FC = () => {
  const isDark = useColorScheme() === 'dark';
  const themeColors = isDark ? Colors.dark : Colors.light;

  const { user, isLoading, recoveryVerified, initializeAuth, handleRecoveryLink } =
    useAuthStore();

  useEffect(() => {
    let isMounted = true;

    const processIncomingUrl = async (url: string | null | undefined) => {
      if (!url || !url.startsWith(RESET_PASSWORD_REDIRECT_URL)) {
        return false;
      }
      const ok = await handleRecoveryLink(url);
      if (!ok && isMounted) {
        const msg = useAuthStore.getState().errorMessage;
        Alert.alert(
          'Link Reset Tidak Valid',
          msg || 'Link reset password sudah kedaluwarsa atau tidak valid. Silakan kirim ulang.'
        );
      }
      return true;
    };

    const bootstrap = async () => {
      const initialUrl = await Linking.getInitialURL().catch(() => null);
      const handledRecovery = await processIncomingUrl(initialUrl);
      if (!handledRecovery) {
        await initializeAuth();
      }
    };

    bootstrap();

    const subscription = Linking.addEventListener('url', event => {
      processIncomingUrl(event.url);
    });

    return () => {
      isMounted = false;
      subscription.remove();
    };
  }, [initializeAuth, handleRecoveryLink]);

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: themeColors.background },
        ]}>
        <Text style={[styles.brandTitle, { color: themeColors.primary }]}>
          KasKita
        </Text>
        <Text style={[styles.brandSubtitle, { color: themeColors.textSecondary }]}>
          Memuat sistem kas keluarga...
        </Text>
        <ActivityIndicator
          size="large"
          color={themeColors.primary}
          style={styles.spinner}
        />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {user && !recoveryVerified ? (
        <Stack.Screen name="Main" component={MainTabNavigator} />
      ) : (
        <Stack.Screen name="Auth" component={AuthNavigator} />
      )}
    </Stack.Navigator>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandTitle: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandSubtitle: {
    fontSize: 14,
    marginTop: 8,
  },
  spinner: {
    marginTop: 24,
  },
});
