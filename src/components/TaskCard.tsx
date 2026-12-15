import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useIsFocused } from '@react-navigation/native';
import { Check, Clock, Calendar, AlertTriangle, Trash2, Star, Pencil, MoreHorizontal, X } from 'lucide-react-native';
import { useTheme } from '@/src/context';
import { useI18n } from '@/src/i18n';
import { spacing, typography, radius, iconSize } from '@/src/theme';
import { Task } from '@/src/storage/entities';
import { priorityColors, categoryColors, getSubtaskProgress, getTaskGroup } from '@/src/utils/taskUtils';
import { haptics } from '@/src/utils/haptics';
import { useReducedMotion } from '@/src/hooks/useReducedMotion';
import { ProgressBar } from './ProgressBar';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const AnimatedView = Animated.createAnimatedComponent(View);

const COMPLETE_THRESHOLD = 80;
const DELETE_THRESHOLD = 160;
const MAX_TRANSLATION = 200;
const SNAP_TIMING = { duration: 220, easing: Easing.out(Easing.cubic) };
const PRESS_TIMING = { duration: 110, easing: Easing.out(Easing.quad) };

type SwipeAction = 'complete' | 'postpone' | 'delete';

interface TaskCardProps {
  task: Task;
  onPress: (task: Task) => void;
  onComplete: (task: Task) => void | Promise<void>;
  onPostpone: (task: Task) => void | Promise<void>;
  onDelete: (task: Task) => void | Promise<void>;
  /** Opens the full edit form without navigating away from the list. */
  onEdit?: (task: Task) => void;
  /** Optional multi-select mode used by the bulk actions bar. */
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (task: Task) => void;
  /** Makes tag chips tappable (used to filter the list by tag). */
  onTagPress?: (tag: string) => void;
  /** Number of other timed tasks overlapping this one. */
  conflictCount?: number;
}

/**
 * Static marker for an active task. A repeating worklet per card kept the UI
 * thread busy on low-end tablets, so the highlight is now drawn once.
 */
function ActivePulse({ color }: { color: string }) {
  return <View style={[styles.activeDot, { backgroundColor: color }]} />;
}

function TaskCardImpl({
  task,
  onPress,
  onComplete,
  onPostpone,
  onDelete,
  onEdit,
  selectionMode = false,
  selected = false,
  onToggleSelect,
  onTagPress,
  conflictCount = 0,
}: TaskCardProps) {
  const { theme, isDark } = useTheme();
  const { t, isRTL } = useI18n();
  const reducedMotion = useReducedMotion();
  // Tabs remain mounted. Stop the pulsing worklet while another tab is open.
  const focused = useIsFocused();
  const reduced = reducedMotion || !focused;

  // +1 in LTR, -1 in RTL. All swipe math is done in "logical" space so the
  // same green/yellow/red actions appear on the mirrored side in RTL.
  const dir = isRTL ? -1 : 1;
  const translateX = useSharedValue(0);
  const cardScale = useSharedValue(1);
  // 0 = none, 1 = complete, 2 = postpone, 3 = delete.
  const zone = useSharedValue(0);

  const runAction = useCallback(
    (action: SwipeAction) => {
      const callback =
        action === 'complete' ? onComplete : action === 'postpone' ? onPostpone : onDelete;

      if (action === 'delete') haptics.warning();
      else haptics.success();

      // Keep the action revealed until persistence finishes, then spring back.
      // If the list reloads and unmounts this card, the reset is harmless.
      Promise.resolve()
        .then(() => callback(task))
        .catch(() => {})
        .finally(() => {
          translateX.value = withTiming(0, SNAP_TIMING);
        });
    },
    [onComplete, onPostpone, onDelete, task, translateX],
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(!selectionMode)
        .activeOffsetX([-15, 15])
        // Let vertical scrolling win immediately; only near-horizontal drags reveal actions.
        .failOffsetY([-12, 12])
        .onUpdate((event) => {
          const logical = event.translationX * dir;
          const clamped = Math.max(-MAX_TRANSLATION, Math.min(MAX_TRANSLATION, logical));
          translateX.value = clamped * dir;

          const nextZone =
            clamped > COMPLETE_THRESHOLD ? 1
            : clamped < -DELETE_THRESHOLD ? 3
            : clamped < -COMPLETE_THRESHOLD ? 2
            : 0;

          if (zone.value !== nextZone) {
            zone.value = nextZone;
            if (nextZone !== 0) runOnJS(haptics.selection)();
          }
        })
        .onEnd((event) => {
          // Include a short velocity projection so a quick flick triggers the action.
          const projected = (event.translationX + event.velocityX * 0.12) * dir;

          let action: SwipeAction | null = null;
          if (projected > COMPLETE_THRESHOLD) action = 'complete';
          else if (projected < -DELETE_THRESHOLD) action = 'delete';
          else if (projected < -COMPLETE_THRESHOLD) action = 'postpone';

          zone.value = 0;

          if (action) {
            translateX.value = withTiming(
              (action === 'complete' ? MAX_TRANSLATION : -MAX_TRANSLATION) * dir,
              { duration: reduced ? 0 : 140, easing: Easing.out(Easing.cubic) },
            );
            runOnJS(runAction)(action);
          } else {
            translateX.value = withTiming(0, SNAP_TIMING);
          }
        })
        .onFinalize(() => {
          zone.value = 0;
        }),
    [selectionMode, dir, reduced, runAction, translateX, zone],
  );

  const priorityColor = priorityColors[task.priority];
  const color = isDark ? priorityColor.dark : priorityColor.light;
  const catColor = categoryColors[task.category];
  const group = getTaskGroup(task);
  const isOverdue = group === 'overdue';
  const isDone = task.status === 'done';
  const isActive = task.status === 'in_progress';
  const isPostponed = task.status === 'postponed';
  const subProgress = getSubtaskProgress(task);
  const [actionsVisible, setActionsVisible] = useState(false);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { scale: cardScale.value }],
  }));

  const completeStyle = useAnimatedStyle(
    () => ({
      opacity: interpolate(translateX.value * dir, [0, COMPLETE_THRESHOLD], [0, 1], 'clamp'),
    }),
    [dir],
  );

  const postponeStyle = useAnimatedStyle(
    () => ({
      opacity: interpolate(
        translateX.value * dir,
        [-DELETE_THRESHOLD, -DELETE_THRESHOLD + 40, -COMPLETE_THRESHOLD, 0],
        [0, 0, 1, 0],
        'clamp',
      ),
    }),
    [dir],
  );

  const deleteStyle = useAnimatedStyle(
    () => ({
      opacity: interpolate(
        translateX.value * dir,
        [-DELETE_THRESHOLD, -DELETE_THRESHOLD + 40],
        [1, 0],
        'clamp',
      ),
    }),
    [dir],
  );

  const categoryLabel =
    task.category === 'custom' && task.customCategory
      ? task.customCategory
      : t(`tasks.category.${task.category}` as Parameters<typeof t>[0]);

  return (
    <View style={styles.wrapper}>
      <AnimatedView
        style={[styles.actionBg, styles.completeAction, { backgroundColor: theme.success }, completeStyle]}
      >
        <View style={styles.actionContent}>
          <Check size={22} color="#FFFFFF" />
          <Text style={styles.actionText}>{t('tasks.swipeComplete')}</Text>
        </View>
      </AnimatedView>

      <AnimatedView
        style={[styles.actionBg, styles.secondaryAction, { backgroundColor: theme.warning }, postponeStyle]}
      >
        <View style={styles.actionContent}>
          <Calendar size={22} color="#FFFFFF" />
          <Text style={styles.actionText}>{t('tasks.swipePostpone')}</Text>
        </View>
      </AnimatedView>

      <AnimatedView
        style={[styles.actionBg, styles.secondaryAction, { backgroundColor: theme.error }, deleteStyle]}
      >
        <View style={styles.actionContent}>
          <Trash2 size={22} color="#FFFFFF" />
          <Text style={styles.actionText}>{t('tasks.swipeDelete')}</Text>
        </View>
      </AnimatedView>

      <GestureDetector gesture={pan}>
        <AnimatedPressable
          onPress={() => {
            haptics.selection();
            if (selectionMode) onToggleSelect?.(task);
            else onPress(task);
          }}
          onPressIn={() => {
            if (!reduced) cardScale.value = withTiming(0.985, PRESS_TIMING);
          }}
          onPressOut={() => {
            cardScale.value = withTiming(1, PRESS_TIMING);
          }}
          accessibilityRole="button"
          accessibilityLabel={task.title}
          accessibilityHint={t('tasks.detail')}
          accessibilityState={{ selected: selectionMode ? selected : undefined }}
          style={[
            styles.card,
            {
              backgroundColor: selected ? theme.primary[50] : isActive ? theme.primary[50] : theme.surface,
              borderColor: selected
                ? theme.primary[500]
                : isActive
                ? theme.primary[300]
                : isOverdue
                ? theme.error + '66'
                : theme.border,
              borderWidth: selected ? 2 : 1,
            },
            cardStyle,
          ]}
        >
          <View style={[styles.priorityBar, { backgroundColor: color }]} />

          <View style={styles.cardContent}>
            <View style={styles.topRow}>
              <Pressable
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityLabel={`${t(isDone ? 'tasks.completed' : 'tasks.swipeComplete')}: ${task.title}`}
                accessibilityState={{ checked: isDone || selected, disabled: isDone && !selectionMode }}
                disabled={isDone && !selectionMode}
                onPress={(event) => {
                  event.stopPropagation();
                  if (selectionMode) {
                    haptics.selection();
                    onToggleSelect?.(task);
                    return;
                  }
                  if (isDone) return;
                  haptics.success();
                  onComplete(task);
                }}
                style={[
                  styles.checkbox,
                  {
                    borderColor: selected || isDone ? theme.success : color,
                    backgroundColor: selected || isDone ? theme.success : 'transparent',
                  },
                ]}
              >
                {(isDone || selected) && <Check size={16} color="#FFFFFF" strokeWidth={3} />}
              </Pressable>

              <View style={styles.titleArea}>
                <Text
                  numberOfLines={3}
                  style={[
                    styles.title,
                    {
                      color: isDone ? theme.text.secondary : theme.text.primary,
                      fontFamily: typography.fontFamilySemiBold,
                      textDecorationLine: isDone ? 'line-through' : 'none',
                    },
                  ]}
                >
                  {task.title}
                </Text>
                {task.description ? (
                  <Text
                    numberOfLines={2}
                    style={[styles.description, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}
                  >
                    {task.description}
                  </Text>
                ) : null}
              </View>

              {onEdit && !selectionMode ? (
                <Pressable
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={t('tasks.edit')}
                  onPress={(event) => {
                    event.stopPropagation();
                    haptics.selection();
                    onEdit(task);
                  }}
                  style={({ pressed }) => [
                    styles.editButton,
                    { backgroundColor: pressed ? theme.surfaceTertiary : theme.surfaceSecondary },
                  ]}
                >
                  <Pencil size={17} color={theme.text.secondary} />
                </Pressable>
              ) : null}
              {!selectionMode ? (
                <Pressable
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('tasks.actions')}
                  accessibilityState={{ expanded: actionsVisible }}
                  onPress={(event) => {
                    event.stopPropagation();
                    setActionsVisible((visible) => !visible);
                  }}
                  style={({ pressed }) => [
                    styles.editButton,
                    { backgroundColor: pressed ? theme.surfaceTertiary : theme.surfaceSecondary },
                  ]}
                >
                  {actionsVisible
                    ? <X size={18} color={theme.text.secondary} />
                    : <MoreHorizontal size={18} color={theme.text.secondary} />}
                </Pressable>
              ) : null}
            </View>

            {actionsVisible && !selectionMode ? (
              <View style={styles.actionMenu}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasks.swipeComplete')}
                  disabled={isDone}
                  onPress={(event) => {
                    event.stopPropagation();
                    setActionsVisible(false);
                    if (!isDone) runAction('complete');
                  }}
                  style={[styles.actionMenuButton, { backgroundColor: theme.successSoft, opacity: isDone ? 0.5 : 1 }]}
                >
                  <Check size={iconSize.md} color={theme.success} />
                  <Text style={[styles.actionMenuText, { color: theme.success, fontFamily: typography.fontFamilySemiBold }]}>
                    {t('tasks.swipeComplete')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasks.swipePostpone')}
                  onPress={(event) => {
                    event.stopPropagation();
                    setActionsVisible(false);
                    runAction('postpone');
                  }}
                  style={[styles.actionMenuButton, { backgroundColor: theme.warningSoft }]}
                >
                  <Calendar size={iconSize.md} color={theme.warning} />
                  <Text style={[styles.actionMenuText, { color: theme.warning, fontFamily: typography.fontFamilySemiBold }]}>
                    {t('tasks.swipePostpone')}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('tasks.swipeDelete')}
                  onPress={(event) => {
                    event.stopPropagation();
                    setActionsVisible(false);
                    runAction('delete');
                  }}
                  style={[styles.actionMenuButton, { backgroundColor: theme.errorSoft }]}
                >
                  <Trash2 size={iconSize.md} color={theme.error} />
                  <Text style={[styles.actionMenuText, { color: theme.error, fontFamily: typography.fontFamilySemiBold }]}>
                    {t('tasks.swipeDelete')}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.metaRow}>
              <View style={[styles.categoryChip, { backgroundColor: catColor + '22' }]}>
                <View style={[styles.categoryDot, { backgroundColor: catColor }]} />
                <Text style={[styles.categoryText, { color: catColor, fontFamily: typography.fontFamilySemiBold }]}>
                  {categoryLabel}
                </Text>
              </View>
              <View style={[styles.priorityChip, { backgroundColor: color + '20' }]}>
                <Text style={[styles.priorityText, { color, fontFamily: typography.fontFamilySemiBold }]}>
                  {t(`tasks.priority.${task.priority}` as Parameters<typeof t>[0])}
                </Text>
              </View>

              <View style={styles.metaRight}>
                {task.isMIT && (
                  <View style={[styles.mitBadge, { backgroundColor: theme.accent[500] + '20' }]}>
                    <Star size={12} color={theme.accent[isDark ? 300 : 600]} fill={theme.accent[isDark ? 300 : 600]} />
                  </View>
                )}
                {conflictCount > 0 && (
                  <View style={[styles.conflictBadge, { backgroundColor: theme.warningSoft }]}>
                    <AlertTriangle size={12} color={theme.warning} />
                    <Text style={[styles.conflictText, { color: theme.warning }]}>
                      {t('tasks.scheduleConflict')}
                    </Text>
                  </View>
                )}
                {isOverdue && (
                  <View style={[styles.overdueBadge, { backgroundColor: theme.errorSoft }]}>
                    <AlertTriangle size={12} color={theme.error} />
                    <Text style={[styles.overdueText, { color: theme.error }]}>
                      {t('tasks.group.overdue')}
                    </Text>
                  </View>
                )}
                {task.time ? (
                  <View style={styles.timeChip}>
                    <Clock size={13} color={theme.text.tertiary} />
                    <Text style={[styles.timeText, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                      {task.time}
                    </Text>
                  </View>
                ) : null}
                {task.estimatedMinutes != null && task.estimatedMinutes > 0 && (
                  <View style={styles.timeChip}>
                    <Text style={[styles.durationText, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                      {task.estimatedMinutes}{t('common.min')}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {task.subtasks.length > 0 && (
              <View style={styles.subtaskRow}>
                <View style={styles.subtaskBar}>
                  <ProgressBar
                    progress={subProgress}
                    height={5}
                    color={theme.primary[500]}
                    trackColor={theme.surfaceTertiary}
                  />
                </View>
                <Text style={[styles.subtaskCount, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                  {task.subtasks.filter((s) => s.done).length}/{task.subtasks.length}
                </Text>
              </View>
            )}

            {task.tags.length > 0 && (
              <View style={styles.tagsRow}>
                {task.tags.slice(0, 3).map((tag, i) => (
                  <Pressable
                    key={i}
                    disabled={!onTagPress}
                    hitSlop={4}
                    onPress={() => onTagPress?.(tag)}
                    style={[styles.tagChip, { backgroundColor: theme.surfaceSecondary }]}
                  >
                    <Text style={[styles.tagText, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                      #{tag}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}

            {isActive && (
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: theme.infoSoft, shadowColor: theme.shadow.color },
                ]}
              >
                <ActivePulse color={theme.primary[500]} />
                <Text style={[styles.statusText, { color: theme.primary[isDark ? 300 : 600], fontFamily: typography.fontFamilySemiBold }]}>
                  {t('tasks.status.in_progress')}
                </Text>
              </View>
            )}
            {isPostponed && (
              <View style={[styles.statusBadge, { backgroundColor: theme.warningSoft }]}>
                <Text style={[styles.statusText, { color: theme.warning, fontFamily: typography.fontFamilySemiBold }]}>
                  {t('tasks.status.postponed')}
                </Text>
              </View>
            )}
          </View>
        </AnimatedPressable>
      </GestureDetector>
    </View>
  );
}

export const TaskCard = React.memo(TaskCardImpl);

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    marginBottom: spacing.sm,
    borderRadius: radius.interactive,
    overflow: 'hidden',
  },
  actionBg: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '100%',
    justifyContent: 'center',
    borderRadius: radius.interactive,
  },
  // Logical start/end styles mirror automatically with RTL.
  completeAction: {
    alignItems: 'flex-end',
    paddingEnd: spacing.xl,
  },
  secondaryAction: {
    alignItems: 'flex-start',
    paddingStart: spacing.xl,
  },
  actionContent: {
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    color: '#FFFFFF',
    fontSize: typography.sizes.xs,
    fontFamily: typography.fontFamilySemiBold,
  },
  card: {
    flexDirection: 'row',
    borderRadius: radius.interactive,
    borderWidth: 1,
    overflow: 'hidden',
    minHeight: 76,
  },
  priorityBar: {
    width: 4,
  },
  cardContent: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  titleArea: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  editButton: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -6,
  },
  actionMenu: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  actionMenuButton: {
    minHeight: 44,
    flexGrow: 1,
    flexBasis: '30%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.pill,
  },
  actionMenuText: {
    fontSize: typography.sizes.xs,
  },
  title: {
    fontSize: typography.sizes.md,
    // Cairo's Arabic glyphs need more vertical room than Latin fonts; a tight
    // line-height clips descenders when numberOfLines is applied.
    lineHeight: typography.sizes.md * 1.65,
  },
  description: {
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * 1.65,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  categoryDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  categoryText: {
    fontSize: typography.sizes.xs,
  },
  priorityChip: {
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  priorityText: {
    fontSize: typography.sizes.xs,
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  conflictBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radius.pill,
  },
  conflictText: {
    fontSize: typography.sizes.xs,
    fontFamily: typography.fontFamilySemiBold,
  },
  overdueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 3,
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radius.pill,
  },
  overdueText: {
    fontSize: typography.sizes.xs,
    fontFamily: typography.fontFamilySemiBold,
  },
  mitBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  timeText: {
    fontSize: typography.sizes.xs,
  },
  durationText: {
    fontSize: typography.sizes.xs,
  },
  subtaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  subtaskBar: {
    flex: 1,
  },
  subtaskCount: {
    fontSize: typography.sizes.xs,
  },
  tagsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  tagChip: {
    paddingVertical: 2,
    paddingHorizontal: spacing.xs + 2,
    borderRadius: radius.sm,
  },
  tagText: {
    fontSize: typography.sizes.xs,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: typography.sizes.xs,
  },
});
