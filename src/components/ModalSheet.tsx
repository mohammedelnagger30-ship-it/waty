import { useCallback, useEffect, useRef, useState, ReactNode } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ModalProps,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/context';
import { useReducedMotion } from '@/src/hooks/useReducedMotion';
import { haptics } from '@/src/utils/haptics';
import { spacing, typography, radius, elevation, shadow, useResponsive } from '@/src/theme';
import { useI18n } from '@/src/i18n';

interface ModalSheetProps
  extends Omit<
    ModalProps,
    'renderToHardwareTextureAndroid' | 'animationType' | 'transparent' | 'visible' | 'onRequestClose'
  > {
  children: ReactNode;
  visible: boolean;
  onClose: () => void;
  title?: string;
}

interface ModalSheetContentProps extends ModalSheetProps {
  onExited?: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedView = Animated.createAnimatedComponent(View);

const OPEN_TIMING = { duration: 260, easing: Easing.out(Easing.cubic) };
const SNAP_TIMING = { duration: 180, easing: Easing.out(Easing.cubic) };

/**
 * Keeps the sheet (and all its gestures/worklets) completely unmounted while
 * closed. The inner sheet still runs its exit animation before unmounting.
 */
export function ModalSheet(props: ModalSheetProps) {
  const [render, setRender] = useState(props.visible);
  const visibleRef = useRef(props.visible);
  visibleRef.current = props.visible;

  useEffect(() => {
    if (props.visible) setRender(true);
  }, [props.visible]);

  const handleExited = useCallback(() => {
    if (!visibleRef.current) setRender(false);
  }, []);

  if (!render) return null;
  return <ModalSheetContent {...props} onExited={handleExited} />;
}

/**
 * Bottom sheet with a choreographed enter/exit, drag-to-dismiss handle and
 * reduced-motion support. Stays mounted until the exit animation finishes.
 */
function ModalSheetContent({ children, visible, onClose, title, onExited, ...modalProps }: ModalSheetContentProps) {
  const { theme } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const responsive = useResponsive();
  const { height: screenHeight } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);

  // 0 = fully closed (off-screen), 1 = fully open.
  const progress = useSharedValue(0);
  const dragStart = useSharedValue(0);
  // Android keeps the sheet anchored to the bottom of the window, so the IME
  // covers the inputs. Lift the sheet by the keyboard height while typing.
  const keyboardOffset = useSharedValue(0);
  const sheetHeight = useSharedValue(0);
  const safetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;
  const finishClose = useCallback(() => {
    setMounted(false);
    onExitedRef.current?.();
  }, []);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted || Platform.OS !== 'android') return;
    const animate = (height: number) => {
      keyboardOffset.value = reduced
        ? height
        : withTiming(height, { duration: 220, easing: Easing.out(Easing.cubic) });
    };
    // Samsung tablets can keep the activity unadjusted for the IME
    // (mAdjustedForIme=false). React Native then emits keyboardDidShow with a
    // zero height, which used to leave every sheet action under the keyboard.
    const fallbackHeight = Math.min(
      560,
      Math.round(screenHeight * (responsive.isShortLandscape ? 0.58 : 0.44)),
    );
    const onShow = (event: { endCoordinates: { height: number } }) => {
      const reported = event?.endCoordinates?.height ?? 0;
      animate(reported > 40 ? reported : fallbackHeight);
    };
    const onHide = () => animate(0);
    const showSub = Keyboard.addListener('keyboardDidShow', onShow);
    const hideSub = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
      keyboardOffset.value = 0;
    };
  }, [mounted, reduced, keyboardOffset, screenHeight, responsive.isShortLandscape]);

  useEffect(() => {
    if (!mounted) return;

    // Fallback in case the animation frame scheduler is unavailable (e.g. a
    // backgrounded tab): the sheet must never stay invisible or mounted forever.
    const clearSafetyTimer = () => {
      if (safetyTimer.current) clearTimeout(safetyTimer.current);
      safetyTimer.current = null;
    };

    if (visible) {
      progress.value = reduced ? 1 : withTiming(1, OPEN_TIMING);
      if (!reduced) {
        safetyTimer.current = setTimeout(() => {
          progress.value = 1;
        }, 400);
      }
      return clearSafetyTimer;
    }

    // Unmount immediately. Screens often close one sheet and open another in
    // the same tick (e.g. quick add -> full form); keeping the old sheet
    // mounted for an exit animation stacks two backdrops and blocks touches.
    progress.value = 0;
    finishClose();
    return clearSafetyTimer;
  }, [visible, mounted, reduced, progress, finishClose]);

  const dismiss = Gesture.Pan()
    .onStart(() => {
      dragStart.value = progress.value;
    })
    .onUpdate((event) => {
      if (event.translationY <= 0) {
        progress.value = dragStart.value;
        return;
      }
      const distance = Math.max(screenHeight, 1);
      progress.value = Math.max(0, dragStart.value - event.translationY / distance);
    })
    .onEnd((event) => {
      if (progress.value < 0.8 || event.velocityY > 700) {
        runOnJS(haptics.light)();
        // Parent sets `visible=false`; the effect above runs the exit animation.
        runOnJS(onClose)();
      } else {
        progress.value = withTiming(1, SNAP_TIMING);
      }
    });

  const sheetStyle = useAnimatedStyle(
    () => {
      // Never push the top of a tall sheet off-screen while the IME is open.
      const maxLift = Math.max(0, screenHeight - sheetHeight.value - 8);
      const lift = Math.min(keyboardOffset.value, maxLift);
      return {
        transform: [
          {
            translateY: interpolate(
              progress.value,
              [0, 1],
              [Math.max(screenHeight, 1), -lift],
              'clamp',
            ),
          },
        ],
      };
    },
    [screenHeight],
  );

  const overlayStyle = useAnimatedStyle(() => ({ opacity: progress.value }));

  if (!mounted) return null;

  return (
    <Modal
      {...modalProps}
      visible={mounted}
      transparent
      backdropColor="transparent"
      animationType="none"
      onRequestClose={onClose}
    >
      <AnimatedPressable
        style={[styles.overlay, { backgroundColor: theme.overlay }, overlayStyle]}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
      >
        <AnimatedPressable
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              shadowColor: theme.shadow.colorStrong,
              shadowOffset: { width: 0, height: -shadow.modal.offsetY },
              shadowOpacity: shadow.modal.opacity,
              shadowRadius: shadow.modal.radius,
              elevation: elevation.modal,
              borderTopLeftRadius: radius.sheet,
              borderTopRightRadius: radius.sheet,
              // On tablets, keep forms at a readable width instead of
              // stretching every field across the whole screen.
              alignSelf: 'center' as const,
              width: '100%',
              maxWidth: responsive.formWidth,
              // Short landscape viewports cannot fit a 90% sheet above the IME.
              maxHeight: responsive.isShortLandscape ? '72%' : '90%',
              paddingLeft: Math.max(spacing.lg, insets.left),
              paddingRight: Math.max(spacing.lg, insets.right),
              // Keep sheet content above the system navigation bar without
              // leaving a large blank band below short forms.
              paddingBottom: Math.max(spacing.md, insets.bottom),
            },
            sheetStyle,
          ]}
          onPress={(event) => event.stopPropagation()}
          onLayout={(event) => {
            sheetHeight.value = event.nativeEvent.layout.height;
          }}
        >
          <GestureDetector gesture={dismiss}>
            <AnimatedView style={styles.handleArea}>
              <View
                style={[
                  styles.handle,
                  {
                    backgroundColor: theme.borderStrong,
                    // Set logical alignment so RTL layout stays correct.
                    alignSelf: 'center',
                  },
                ]}
              />
            </AnimatedView>
          </GestureDetector>

          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.content}>
            <View style={styles.header}>
              {title ? (
                <Text style={[styles.title, { color: theme.text.primary, fontFamily: typography.fontFamilyBold }]}>
                  {title}
                </Text>
              ) : <View style={styles.titleSpacer} />}
              <Pressable
                onPress={onClose}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                style={({ pressed }) => [
                  styles.closeButton,
                  { backgroundColor: pressed ? theme.surfaceTertiary : theme.surfaceSecondary },
                ]}
              >
                <X size={20} color={theme.text.secondary} />
              </Pressable>
            </View>
            {children}
          </KeyboardAvoidingView>
        </AnimatedPressable>
      </AnimatedPressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    overflow: 'hidden',
    paddingTop: spacing.sm,
  },
  handleArea: {
    width: '100%',
    paddingVertical: spacing.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  content: {
    width: '100%',
    // The sheet has a max height, not a fixed one. Without allowing this
    // wrapper to shrink, tall forms grow past the sheet and their save/cancel
    // buttons end up below the viewport where they cannot be reached.
    flexShrink: 1,
    minHeight: 0,
  },
  title: {
    fontSize: typography.sizes.xl,
    flex: 1,
  },
  header: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  titleSpacer: {
    flex: 1,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
