import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/src/context';
import { typography } from '@/src/theme';

interface ProgressRingProps {
  progress: number; // 0-100
  size?: number;
  strokeWidth?: number;
  label?: string;
  color?: string;
}

/**
 * Static SVG ring. Reanimated worklets and animated SVG strokes forced a
 * native redraw on every frame, which stalled tab switches on the tablet.
 */
export const ProgressRing = React.memo(function ProgressRing({
  progress,
  size = 120,
  strokeWidth = 10,
  label,
  color,
}: ProgressRingProps) {
  const { theme } = useTheme();
  const ringRadius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * ringRadius;
  const center = size / 2;
  const value = Math.max(0, Math.min(100, progress));
  const offset = circumference - (value / 100) * circumference;

  // Reaching 100% flips the ring and the number to the success color and adds
  // a soft outer glow, making completion immediately visible.
  const complete = value >= 100;
  const ringColor = complete ? theme.success : color ?? theme.primary[500];

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }}
      style={[styles.container, { width: size, height: size }]}
    >
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={ringRadius}
          stroke={theme.surfaceTertiary}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={center}
          cy={center}
          r={ringRadius}
          stroke={ringColor}
          strokeWidth={strokeWidth + 2}
          strokeOpacity={0.22}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          fill="none"
          transform={`rotate(-90 ${center} ${center})`}
        />
        <Circle
          cx={center}
          cy={center}
          r={ringRadius}
          stroke={ringColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          fill="none"
          transform={`rotate(-90 ${center} ${center})`}
        />
      </Svg>
      <View style={styles.labelContainer}>
        <Text
          style={[
            styles.percentage,
            {
              color: complete ? theme.success : theme.text.primary,
              fontFamily: typography.fontFamilyBold,
            },
          ]}
        >
          {Math.round(value)}%
        </Text>
        {label && (
          <Text style={[styles.label, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
            {label}
          </Text>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelContainer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentage: {
    fontSize: 22,
  },
  label: {
    fontSize: 11,
    marginTop: 2,
  },
});
