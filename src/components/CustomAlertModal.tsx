import React, { useEffect, useRef, useCallback } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Circle } from 'react-native-svg';
import { useAlertStore, AlertButton, AlertVariant } from '../store/useAlertStore';
import { Colors, Spacing } from '../theme';

const AlertStatusIcon: React.FC<{
  variant: AlertVariant;
  isDestructiveConfirm: boolean;
  color: string;
}> = ({ variant, isDestructiveConfirm, color }) => {
  if (variant === 'success') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M5 13l4 4L19 7"
          stroke={color}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (variant === 'error' || (variant === 'confirm' && isDestructiveConfirm)) {
    return (
      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
        <Path
          d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
          stroke={color}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d="M12 9v4"
          stroke={color}
          strokeWidth={2.3}
          strokeLinecap="round"
        />
        <Circle cx={12} cy={16.5} r={1.2} fill={color} />
      </Svg>
    );
  }

  if (variant === 'confirm') {
    return (
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M9.5 9a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 3.5"
          stroke={color}
          strokeWidth={2.3}
          strokeLinecap="round"
        />
        <Circle cx={12} cy={16.5} r={1.25} fill={color} />
      </Svg>
    );
  }

  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 11v5"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Circle cx={12} cy={7.5} r={1.25} fill={color} />
    </Svg>
  );
};

/**
 * Modern minimalist global alert & toast notification modal.
 * - Notices (success, error, info): sleek floating top toast with icon,
 *   smooth slide/fade animation, auto-close, and tap-anywhere dismissal.
 * - Confirmations: centered minimalist dialog with icon and explicit actions.
 */
export const CustomAlertModal: React.FC = () => {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === 'dark';
  const theme = isDark ? Colors.dark : Colors.light;
  const { current, dismissAlert } = useAlertStore();

  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.95)).current;
  const translateY = useRef(new Animated.Value(-20)).current;
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isClosingRef = useRef(false);

  const clearAutoClose = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const animateOut = useCallback(
    (afterClose?: () => void) => {
      if (isClosingRef.current) return;
      isClosingRef.current = true;
      clearAutoClose();

      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.96,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -16,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start(() => {
        isClosingRef.current = false;
        dismissAlert();
        afterClose?.();
      });
    },
    [dismissAlert, opacity, scale, translateY]
  );

  useEffect(() => {
    if (!current) {
      clearAutoClose();
      return;
    }

    isClosingRef.current = false;
    const isConfirm = current.variant === 'confirm';
    opacity.setValue(0);
    scale.setValue(isConfirm ? 0.92 : 0.96);
    translateY.setValue(isConfirm ? 8 : -24);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 210,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        bounciness: 5,
        speed: 20,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        bounciness: 6,
        speed: 18,
        useNativeDriver: true,
      }),
    ]).start();

    if (current.autoCloseMs && current.autoCloseMs > 0) {
      timerRef.current = setTimeout(() => {
        const singleBtn =
          current.buttons && current.buttons.length === 1
            ? current.buttons[0]
            : undefined;
        animateOut(singleBtn?.onPress);
      }, current.autoCloseMs);
    }

    return () => {
      clearAutoClose();
    };
  }, [current, animateOut, opacity, scale, translateY]);

  if (!current) return null;

  const isConfirm = current.variant === 'confirm';
  const isDestructiveConfirm =
    isConfirm && !!current.buttons?.some((b) => b.style === 'destructive');

  const accentColor =
    current.variant === 'success'
      ? theme.success
      : isDestructiveConfirm
      ? '#F59E0B'
      : current.variant === 'error'
      ? theme.danger
      : theme.primary;

  const handleBackdropPress = () => {
    if (isConfirm) return;
    const singleBtn =
      current.buttons && current.buttons.length === 1
        ? current.buttons[0]
        : undefined;
    animateOut(singleBtn?.onPress);
  };

  const handleButtonPress = (btn: AlertButton) => {
    animateOut(btn.onPress);
  };

  return (
    <Modal
      visible={!!current}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {
        if (!isConfirm) {
          handleBackdropPress();
        } else {
          const cancelBtn = current.buttons?.find((b) => b.style === 'cancel');
          animateOut(cancelBtn?.onPress);
        }
      }}>
      <Animated.View
        style={[
          styles.overlay,
          isConfirm
            ? styles.overlayCenter
            : [styles.overlayTop, { paddingTop: Math.max(insets.top + 12, 24) }],
          { opacity },
        ]}>
        <TouchableOpacity
          style={[
            styles.backdrop,
            {
              backgroundColor: isConfirm
                ? 'rgba(15, 23, 42, 0.45)'
                : 'rgba(15, 23, 42, 0.06)',
            },
          ]}
          activeOpacity={1}
          onPress={handleBackdropPress}
        />

        {isConfirm ? (
          <Animated.View
            style={[
              styles.confirmCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                transform: [{ scale }, { translateY }],
              },
            ]}>
            <View
              style={[
                styles.confirmIconCircle,
                { backgroundColor: accentColor + '18' },
              ]}>
              <AlertStatusIcon
                variant={current.variant}
                isDestructiveConfirm={isDestructiveConfirm}
                color={accentColor}
              />
            </View>

            <Text style={[styles.confirmTitle, { color: theme.text }]}>
              {current.title}
            </Text>

            {current.message ? (
              <Text
                style={[styles.confirmMessage, { color: theme.textSecondary }]}>
                {current.message}
              </Text>
            ) : null}

            {current.buttons && current.buttons.length > 0 ? (
              <View style={styles.buttonRow}>
                {current.buttons.map((btn, index) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';
                  return (
                    <TouchableOpacity
                      key={`${btn.text || 'btn'}-${index}`}
                      onPress={() => handleButtonPress(btn)}
                      activeOpacity={0.8}
                      style={[
                        styles.actionBtn,
                        {
                          backgroundColor: isCancel
                            ? isDark
                              ? '#1E293B'
                              : '#F1F5F9'
                            : isDestructive
                            ? theme.danger
                            : theme.primary,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.actionBtnText,
                          { color: isCancel ? theme.text : '#FFFFFF' },
                        ]}>
                        {btn.text || 'OK'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </Animated.View>
        ) : (
          <Animated.View
            style={[
              styles.toastCard,
              {
                backgroundColor: theme.surface,
                borderColor: isDark ? '#334155' : '#E2E8F0',
                transform: [{ scale }, { translateY }],
              },
            ]}>
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={handleBackdropPress}
              style={styles.toastTouchArea}>
              <View
                style={[
                  styles.toastIconCircle,
                  { backgroundColor: accentColor + '18' },
                ]}>
                <AlertStatusIcon
                  variant={current.variant}
                  isDestructiveConfirm={false}
                  color={accentColor}
                />
              </View>

              <View style={styles.toastTextCol}>
                <Text
                  style={[styles.toastTitle, { color: theme.text }]}
                  numberOfLines={1}>
                  {current.title}
                </Text>
                {current.message ? (
                  <Text
                    style={[
                      styles.toastMessage,
                      { color: theme.textSecondary },
                    ]}
                    numberOfLines={3}>
                    {current.message}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          </Animated.View>
        )}
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    paddingHorizontal: Spacing.md,
  },
  overlayTop: {
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  overlayCenter: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  toastCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 18,
    borderWidth: 1,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
  },
  toastTouchArea: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  toastIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastTextCol: {
    flex: 1,
  },
  toastTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  toastMessage: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: 1,
    padding: Spacing.lg,
    alignItems: 'center',
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
  },
  confirmIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  confirmTitle: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 6,
  },
  confirmMessage: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: Spacing.lg,
  },
  actionBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
