import { View, Pressable, StyleSheet, type ViewStyle } from 'react-native';
import { ReactNode } from 'react';
import { useTheme } from '@/src/context';
import { spacing, radius, elevation, shadow } from '@/src/theme';

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  padded?: boolean;
  onPress?: () => void;
}

export function Card({ children, style, padded = true, onPress }: CardProps) {
  const { theme } = useTheme();

  const cardStyle = [
    styles.card,
    {
      backgroundColor: theme.surface,
      borderRadius: onPress ? radius.interactive : radius.surface,
      shadowColor: theme.shadow.color,
      shadowOffset: { width: 0, height: shadow.surface.offsetY },
      shadowOpacity: shadow.surface.opacity,
      shadowRadius: shadow.surface.radius,
      elevation: elevation.surface,
      borderWidth: 1,
      borderColor: theme.border,
    },
    padded ? styles.padded : null,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [...cardStyle, pressed && styles.pressed]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {},
  padded: {
    padding: spacing.lg,
  },
  pressed: {
    opacity: 0.94,
  },
});
