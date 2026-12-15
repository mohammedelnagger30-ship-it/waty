import { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Plus } from 'lucide-react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '@/src/context';
import { useI18n } from '@/src/i18n';
import { usePressAnimation } from '@/src/hooks/usePressAnimation';
import { haptics } from '@/src/utils/haptics';
import {
  spacing,
  radius,
  elevation,
  shadow,
  iconSize,
  iconStroke,
  useResponsive,
} from '@/src/theme';

interface FABProps {
  onPress: () => void;
  icon?: ReactNode;
  bottom?: number;
  accessibilityLabel?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FAB({ onPress, icon, bottom = spacing.md, accessibilityLabel }: FABProps) {
  const { theme } = useTheme();
  const { t } = useI18n();
  const responsive = useResponsive();
  const { onPressIn, onPressOut, style: pressStyle } = usePressAnimation({
    scaleTo: 0.9,
    opacityTo: 0.92,
  });

  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t('common.add')}
      onPressIn={() => {
        onPressIn();
        haptics.light();
      }}
      onPressOut={onPressOut}
      style={[
        styles.fab,
        {
          backgroundColor: theme.primary[600],
          // The tab screen's area already ends at the top of the tab bar, so
          // `bottom` is measured from there (no system inset needed here).
          bottom,
          width: responsive.isWide ? 64 : 56,
          height: responsive.isWide ? 64 : 56,
          borderColor: 'rgba(255,255,255,0.18)',
          shadowColor: theme.shadow.color,
          shadowOffset: { width: 0, height: shadow.floating.offsetY },
          shadowOpacity: shadow.floating.opacity,
          shadowRadius: shadow.floating.radius,
          elevation: elevation.floating,
        },
        pressStyle,
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.halo, { borderColor: theme.primary[500] }]}
      />
      {icon ?? <Plus size={iconSize.xxl + 4} color="#FFFFFF" strokeWidth={iconStroke.emphasis} />}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    end: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    top: -4,
    bottom: -4,
    left: -4,
    right: -4,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    opacity: 0.1,
  },
});
