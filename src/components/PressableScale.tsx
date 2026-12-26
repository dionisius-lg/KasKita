import React, { useRef } from 'react';
import {
  Animated,
  TouchableOpacity,
  TouchableOpacityProps,
  StyleProp,
  ViewStyle,
} from 'react-native';

interface PressableScaleProps extends Omit<TouchableOpacityProps, 'style'> {
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/**
 * Lightweight native-driver micro-press animation wrapper for interactive rows and buttons.
 */
export const PressableScale: React.FC<PressableScaleProps> = ({
  scaleTo = 0.985,
  style,
  children,
  onPressIn,
  onPressOut,
  disabled,
  activeOpacity = 0.8,
  ...rest
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn: TouchableOpacityProps['onPressIn'] = (e) => {
    if (!disabled) {
      Animated.spring(scaleAnim, {
        toValue: scaleTo,
        useNativeDriver: true,
        speed: 40,
        bounciness: 0,
      }).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut: TouchableOpacityProps['onPressOut'] = (e) => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
    onPressOut?.(e);
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
      <TouchableOpacity
        {...rest}
        disabled={disabled}
        activeOpacity={activeOpacity}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={style}>
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};
