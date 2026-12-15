import { View, StyleSheet } from 'react-native';
import { useTheme } from '@/src/context';

interface ProgressBarProps {
  progress: number; // 0-100
  color?: string;
  height?: number;
  trackColor?: string;
}

/**
 * Static progress bar. Animating every bar in a long list kept the UI thread
 * busy on low-end devices; the fill now paints directly from its value.
 */
export function ProgressBar({ progress, color, height = 8, trackColor }: ProgressBarProps) {
  const { theme } = useTheme();
  const value = Math.max(0, Math.min(100, progress));
  const complete = value >= 100;
  const barColor = complete ? theme.success : color ?? theme.primary[500];

  return (
    <View
      style={[
        styles.track,
        {
          backgroundColor: trackColor ?? theme.surfaceTertiary,
          height,
          borderRadius: height / 2,
        },
      ]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${value}%`,
            backgroundColor: barColor,
            borderRadius: height / 2,
            shadowColor: theme.success,
            shadowOpacity: complete ? 0.5 : 0,
            shadowRadius: complete ? 9 : 0,
          },
        ]}
      >
        <View style={styles.sheen} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    overflow: 'hidden',
  },
  sheen: {
    position: 'absolute',
    top: 1,
    left: 4,
    right: 4,
    height: 1,
    borderRadius: 1,
    backgroundColor: 'rgba(255,255,255,0.38)',
  },
});
