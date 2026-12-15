import { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Plus, X, Check, Trash2, Calendar, Tag as TagIcon, Repeat, StickyNote, ListChecks, BellRing, Volume2 } from 'lucide-react-native';
import { useTheme } from '@/src/context';
import { useI18n, type TranslationKey } from '@/src/i18n';
import { spacing, typography, radius, useResponsive } from '@/src/theme';
import { ModalSheet } from './ModalSheet';
import { TimePickerField } from './TimePickerField';
import { Button } from './Button';
import { Chip } from './Chip';
import { Input } from './Input';
import { QuickTimeChips } from './QuickTimeChips';
import { Task, TaskPriority, TaskCategory, RepeatType, Subtask, ReminderOffset, AlarmSoundId } from '@/src/storage/entities';
import { taskRepository } from '@/src/storage';
import { ALARM_PRESETS, previewAlarm } from '@/src/notifications';
import {
  createDefaultTask,
  createSubtask,
  allCategories,
  allPriorities,
  allRepeatTypes,
  weekDays,
  priorityColors,
  categoryColors,
  dependsOnReachesInIndex,
  indexTasksById,
} from '@/src/utils/taskUtils';
import { parseSmartInput } from '@/src/utils/smartInput';
import { suggestEstimate } from '@/src/utils/insights';

interface TaskFormModalProps {
  visible: boolean;
  onClose: () => void;
  /** Return false to keep the form open when persistence fails. */
  onSave: (task: Task) => void | boolean | Promise<void | boolean>;
  onDelete?: (id: string) => void | Promise<void>;
  editingTask?: Task | null;
  initialTask?: Task | null;
}

const weekDayLabelsAr = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const weekDayLabelsEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const contextLabelsAr = ['المنزل', 'العمل', 'الخارج', 'مع أشخاص'];
const contextLabelsEn = ['Home', 'Work', 'Out & about', 'With people'];

const REMINDER_OPTIONS: ReminderOffset[] = ['at_time', '5', '10', '15', '30', '60', 'custom'];
const reminderLabelKeys: Record<ReminderOffset, TranslationKey> = {
  at_time: 'notifications.reminderAtTime',
  '5': 'notifications.reminder5',
  '10': 'notifications.reminder10',
  '15': 'notifications.reminder15',
  '30': 'notifications.reminder30',
  '60': 'notifications.reminder60',
  custom: 'notifications.reminderCustom',
};

export function TaskFormModal({ visible, onClose, onSave, onDelete, editingTask, initialTask }: TaskFormModalProps) {
  const { theme, isDark } = useTheme();
  const { t, language } = useI18n();
  const responsive = useResponsive();
  const scrollRef = useRef<ScrollView>(null);

  const [task, setTask] = useState<Task>(createDefaultTask());
  const [tagInput, setTagInput] = useState('');
  const [subtaskInput, setSubtaskInput] = useState('');
  const [showCustomCat, setShowCustomCat] = useState(false);
  const [dependencyOptions, setDependencyOptions] = useState<Task[]>([]);
  const [saving, setSaving] = useState(false);

  // Only seed the form on the closed -> open transition. The detail screen
  // reloads the task after every save; re-seeding from that new object would
  // otherwise silently discard whatever the user is typing.
  const wasVisible = useRef(false);
  useEffect(() => {
    if (!visible) {
      wasVisible.current = false;
      return;
    }
    if (wasVisible.current) return;
    wasVisible.current = true;
    if (editingTask) {
      setTask({ ...editingTask });
      setShowCustomCat(editingTask.category === 'custom');
    } else {
      setTask(initialTask ? { ...initialTask } : createDefaultTask());
      setShowCustomCat(initialTask?.category === 'custom');
    }
    setTagInput('');
    setSubtaskInput('');
  }, [visible, editingTask, initialTask]);

  useEffect(() => {
    if (!visible) return;
    void taskRepository.getAll().then((all) => {
      const byId = indexTasksById(all);
      setDependencyOptions(
        all.filter(
          (item) => item.id !== task.id && !dependsOnReachesInIndex(item.id, task.id, byId),
        ),
      );
    });
  }, [visible, task.id]);

  const update = (updates: Partial<Task>) => setTask((prev) => ({ ...prev, ...updates }));

  const handleTitleChange = (value: string) => {
    if (editingTask) {
      update({ title: value });
      return;
    }
    const parsed = parseSmartInput(value);
    setTask((prev) => ({
      ...prev,
      title: value,
      date: parsed.date ?? prev.date,
      time: parsed.time ?? prev.time,
    }));
  };

  const addTag = () => {
    const trimmed = tagInput.trim();
    if (trimmed && !task.tags.includes(trimmed)) {
      update({ tags: [...task.tags, trimmed] });
    }
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    update({ tags: task.tags.filter((t) => t !== tag) });
  };

  const addSubtask = () => {
    const trimmed = subtaskInput.trim();
    if (trimmed) {
      update({ subtasks: [...task.subtasks, createSubtask(trimmed)] });
    }
    setSubtaskInput('');
  };

  const toggleSubtask = (id: string) => {
    update({
      subtasks: task.subtasks.map((s) => (s.id === id ? { ...s, done: !s.done } : s)),
    });
  };

  const removeSubtask = (id: string) => {
    update({ subtasks: task.subtasks.filter((s) => s.id !== id) });
  };

  const toggleRepeatDay = (day: number) => {
    const days = task.repeatDays ?? [];
    update({
      repeatDays: days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort(),
    });
  };

  const toggleReminder = (offset: ReminderOffset) => {
    const current = task.reminderOffsets ?? [];
    update({
      reminderOffsets: current.includes(offset)
        ? current.filter((o) => o !== offset)
        : [...current, offset],
    });
  };

  const toggleDependency = (id: string) => {
    const current = task.dependsOn ?? [];
    update({
      dependsOn: current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    });
  };

  const handleSave = async () => {
    if (!task.title.trim() || saving) return;
    const parsed = editingTask ? null : parseSmartInput(task.title);
    setSaving(true);
    try {
      const saved = await onSave({
        ...task,
        title: (parsed?.title || task.title).trim(),
        date: parsed?.date ?? task.date,
        time: parsed?.time ?? task.time,
        updatedAt: new Date().toISOString(),
      });
      if (saved !== false) onClose();
    } catch (error) {
      Alert.alert(
        t('common.error'),
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (editingTask && onDelete) {
      await onDelete(editingTask.id);
      onClose();
    }
  };

  const weekLabels = language === 'ar' ? weekDayLabelsAr : weekDayLabelsEn;
  const isEditing = !!editingTask;
  const suggestedMinutes = isEditing && task.actualMinutes > 0
    ? suggestEstimate(task.estimatedMinutes ?? 0, [task.actualMinutes])
    : null;

  return (
    <ModalSheet visible={visible} onClose={onClose} title={isEditing ? t('tasks.edit') : t('tasks.new')}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: spacing.xl }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Title */}
          <Input
            value={task.title}
            onChangeText={handleTitleChange}
            placeholder={t('tasks.field.title')}
            label={t('tasks.field.title')}
          />

          {/* Description */}
          <View style={styles.fieldGap}>
            <Input
              value={task.description ?? ''}
              onChangeText={(v) => update({ description: v })}
              placeholder={t('tasks.field.description')}
              label={t('tasks.field.description')}
              multiline
              numberOfLines={2}
            />
          </View>

          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {language === 'ar' ? 'السياق أو المكان' : 'Context or place'}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {(language === 'ar' ? contextLabelsAr : contextLabelsEn).map((label) => (
                <Chip
                  key={label}
                  selected={task.contextLabel === label}
                  onPress={() => update({ contextLabel: task.contextLabel === label ? undefined : label })}
                >
                  {label}
                </Chip>
              ))}
            </View>
          </View>

          {/* Most Important Task */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.mitLabel')}
            </Text>
            <Chip selected={!!task.isMIT} onPress={() => update({ isMIT: !task.isMIT })}>
              {t('tasks.mit')}
            </Chip>
          </View>

          {/* Date & Time row: stack on compact screens so the Arabic/English
              time label never gets clipped inside a half-width field. */}
          <View style={[styles.row, styles.fieldGap, responsive.isCompact && styles.rowStacked]}>
            <View style={styles.flex1}>
              <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
                {t('tasks.field.date')}
              </Text>
              <View style={[styles.dateInput, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, borderRadius: radius.md }]}>
                <Calendar size={18} color={theme.text.tertiary} style={{ marginEnd: spacing.sm }} />
                <TextInput
                  value={task.date}
                  onChangeText={(v) => update({ date: v })}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.text.tertiary}
                  style={[styles.textInput, { color: theme.text.primary, fontFamily: typography.fontFamily }]}
                />
              </View>
            </View>
            <View style={styles.flex1}>
              <TimePickerField
                label={t('tasks.field.time')}
                value={task.time ?? ''}
                onChange={(next) => update({ time: next || undefined })}
                allowClear
                compact
              />
            </View>
          </View>

          {/* One-tap date/time presets */}
          <View style={styles.fieldGap}>
            <QuickTimeChips
              date={task.date}
              time={task.time ?? ''}
              onSelect={(preset) => update({ date: preset.date, time: preset.time || undefined })}
            />
          </View>

          {/* Per-task reminders */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.reminder')}
            </Text>
            <View style={styles.chipRow}>
              <Chip
                selected={task.reminderOffsets === undefined}
                onPress={() => update({ reminderOffsets: undefined })}
              >
                {t('tasks.reminder.default')}
              </Chip>
              <Chip
                selected={task.reminderOffsets?.length === 0}
                onPress={() => update({ reminderOffsets: [] })}
              >
                {t('tasks.reminder.none')}
              </Chip>
              {REMINDER_OPTIONS.map((offset) => (
                <Chip
                  key={offset}
                  selected={(task.reminderOffsets ?? []).includes(offset)}
                  onPress={() => toggleReminder(offset)}
                >
                  {t(reminderLabelKeys[offset])}
                </Chip>
              ))}
            </View>
            {(task.reminderOffsets ?? []).includes('custom') && (
              <View style={{ marginTop: spacing.sm }}>
                <Input
                  value={task.reminderCustomMinutes ? String(task.reminderCustomMinutes) : ''}
                  onChangeText={(v) => update({ reminderCustomMinutes: Math.max(1, parseInt(v, 10) || 1) })}
                  placeholder="15"
                  label={t('notifications.customMinutes')}
                />
              </View>
            )}
          </View>

          {/* Loud alarm with a different tone + vibration for each task */}
          <View style={styles.fieldGap}>
            <View style={styles.alarmHeader}>
              <BellRing size={17} color={theme.primary[500]} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: theme.text.primary, fontFamily: typography.fontFamilySemiBold }]}>
                  {t('alarm.title')}
                </Text>
                <Text style={[styles.fieldHint, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                  {t('alarm.subtitle')}
                </Text>
              </View>
            </View>
            <View style={styles.chipRow}>
              {ALARM_PRESETS.map((preset) => (
                <Chip
                  key={preset.id}
                  selected={(task.alarmSound ?? ALARM_PRESETS[0].id) === preset.id}
                  onPress={() => update({ alarmSound: preset.id as AlarmSoundId })}
                >
                  {t(preset.labelKey as TranslationKey)}
                </Chip>
              ))}
            </View>
            <View style={styles.alarmFooter}>
              <Text style={[styles.fieldHint, { color: theme.text.tertiary, fontFamily: typography.fontFamily, flex: 1 }]}>
                {t(
                  ALARM_PRESETS.find((p) => p.id === (task.alarmSound ?? ALARM_PRESETS[0].id))!.descKey as TranslationKey,
                )}
              </Text>
              <Pressable
                onPress={() => { void previewAlarm(task.alarmSound ?? ALARM_PRESETS[0].id); }}
                style={({ pressed }) => [
                  styles.previewBtn,
                  { backgroundColor: theme.primary[500] + '1F', opacity: pressed ? 0.7 : 1 },
                ]}
              >
                <Volume2 size={15} color={theme.primary[500]} />
                <Text style={{ color: theme.primary[500], fontFamily: typography.fontFamilySemiBold, fontSize: typography.sizes.sm }}>
                  {t('alarm.test')}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Estimated duration & Deadline row */}
          <View style={[styles.row, styles.fieldGap]}>
            <View style={styles.flex1}>
              <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
                {t('tasks.field.duration')}
              </Text>
              <View style={[styles.dateInput, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, borderRadius: radius.md }]}>
                <TextInput
                  value={task.estimatedMinutes ? String(task.estimatedMinutes) : ''}
                  onChangeText={(v) => update({ estimatedMinutes: v ? parseInt(v, 10) || 0 : undefined })}
                  placeholder="0"
                  placeholderTextColor={theme.text.tertiary}
                  keyboardType="numeric"
                  style={[styles.textInput, { color: theme.text.primary, fontFamily: typography.fontFamily }]}
                />
              </View>
              {suggestedMinutes ? (
                <Pressable
                  onPress={() => update({ estimatedMinutes: suggestedMinutes })}
                  style={({ pressed }) => [
                    styles.estimateSuggestion,
                    {
                      backgroundColor: theme.primary[500] + '18',
                      opacity: pressed ? 0.75 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.estimateSuggestionText, { color: theme.primary[500], fontFamily: typography.fontFamilySemiBold }]}>
                    {`${t('stats.suggestEstimate')}: ${suggestedMinutes} ${t('common.min')}`}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
                {t('tasks.field.deadline')}
              </Text>
              <View style={[styles.dateInput, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, borderRadius: radius.md }]}>
                <Calendar size={18} color={theme.text.tertiary} style={{ marginEnd: spacing.sm }} />
                <TextInput
                  value={task.deadline ?? ''}
                  onChangeText={(v) => update({ deadline: v || undefined })}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={theme.text.tertiary}
                  style={[styles.textInput, { color: theme.text.primary, fontFamily: typography.fontFamily }]}
                />
              </View>
            </View>
          </View>

          {/* Priority */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.field.priority')}
            </Text>
            <View style={styles.chipRow}>
              {allPriorities.map((p) => {
                const pc = priorityColors[p];
                const color = isDark ? pc.dark : pc.light;
                return (
                  <Chip
                    key={p}
                    selected={task.priority === p}
                    color={color}
                    onPress={() => update({ priority: p })}
                  >
                    {t(`tasks.priority.${p}` as Parameters<typeof t>[0])}
                  </Chip>
                );
              })}
            </View>
          </View>

          {/* Category */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.field.category')}
            </Text>
            <View style={styles.chipRow}>
              {allCategories.map((c) => (
                <Chip
                  key={c}
                  selected={task.category === c}
                  color={categoryColors[c]}
                  onPress={() => {
                    update({ category: c });
                    setShowCustomCat(c === 'custom');
                  }}
                >
                  {t(`tasks.category.${c}` as Parameters<typeof t>[0])}
                </Chip>
              ))}
            </View>
            {showCustomCat && (
              <View style={{ marginTop: spacing.sm }}>
                <Input
                  value={task.customCategory ?? ''}
                  onChangeText={(v) => update({ customCategory: v })}
                  placeholder={t('tasks.field.customCategory')}
                />
              </View>
            )}
          </View>

          {/* Tags */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.field.tags')}
            </Text>
            <View style={[styles.tagInputRow, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, borderRadius: radius.md }]}>
              <TagIcon size={18} color={theme.text.tertiary} style={{ marginEnd: spacing.sm }} />
              <TextInput
                value={tagInput}
                onChangeText={setTagInput}
                placeholder={t('tasks.tags.placeholder')}
                placeholderTextColor={theme.text.tertiary}
                style={[styles.textInput, { color: theme.text.primary, fontFamily: typography.fontFamily }]}
                onSubmitEditing={addTag}
                returnKeyType="done"
              />
            </View>
            {task.tags.length > 0 && (
              <View style={[styles.chipRow, { marginTop: spacing.sm }]}>
                {task.tags.map((tag) => (
                  <Pressable
                    key={tag}
                    onPress={() => removeTag(tag)}
                    style={[styles.tagPill, { backgroundColor: theme.surfaceTertiary }]}
                  >
                    <Text style={[styles.tagPillText, { color: theme.text.secondary, fontFamily: typography.fontFamily }]}>
                      #{tag}
                    </Text>
                    <X size={12} color={theme.text.tertiary} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Task dependencies */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.dependsOn')}
            </Text>
            <Text style={[styles.fieldHint, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
              {t('tasks.dependsOnHint')}
            </Text>
            {dependencyOptions.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dependencyRow}>
                {dependencyOptions.map((candidate) => (
                  <Chip
                    key={candidate.id}
                    selected={(task.dependsOn ?? []).includes(candidate.id)}
                    onPress={() => toggleDependency(candidate.id)}
                  >
                    {candidate.title}
                  </Chip>
                ))}
              </ScrollView>
            ) : (
              <Text style={[styles.fieldHint, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                {t('tasks.dependsOnEmpty')}
              </Text>
            )}
          </View>

          {/* Subtasks */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.field.subtasks')}
            </Text>
            <View style={[styles.tagInputRow, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, borderRadius: radius.md }]}>
              <ListChecks size={18} color={theme.text.tertiary} style={{ marginEnd: spacing.sm }} />
              <TextInput
                value={subtaskInput}
                onChangeText={setSubtaskInput}
                placeholder={t('tasks.subtasks.add')}
                placeholderTextColor={theme.text.tertiary}
                style={[styles.textInput, { color: theme.text.primary, fontFamily: typography.fontFamily }]}
                onSubmitEditing={addSubtask}
                returnKeyType="done"
              />
              {subtaskInput.trim() ? (
                <Pressable onPress={addSubtask} hitSlop={8}>
                  <Plus size={20} color={theme.primary[500]} />
                </Pressable>
              ) : null}
            </View>
            {task.subtasks.length > 0 && (
              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                {task.subtasks.map((st: Subtask) => (
                  <View key={st.id} style={[styles.subtaskItem, { backgroundColor: theme.surfaceSecondary, borderRadius: radius.md }]}>
                    <Pressable
                      hitSlop={8}
                      onPress={() => toggleSubtask(st.id)}
                      style={[
                        styles.subtaskCheckbox,
                        {
                          borderColor: st.done ? theme.primary[500] : theme.borderStrong,
                          backgroundColor: st.done ? theme.primary[500] : 'transparent',
                        },
                      ]}
                    >
                      {st.done && <Check size={14} color="#FFFFFF" strokeWidth={3} />}
                    </Pressable>
                    <Text
                      style={[
                        styles.subtaskText,
                        {
                          color: st.done ? theme.text.tertiary : theme.text.primary,
                          fontFamily: typography.fontFamily,
                          textDecorationLine: st.done ? 'line-through' : 'none',
                        },
                      ]}
                    >
                      {st.title}
                    </Text>
                    <Pressable onPress={() => removeSubtask(st.id)} hitSlop={8}>
                      <Trash2 size={16} color={theme.text.tertiary} />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Repeat */}
          <View style={styles.fieldGap}>
            <Text style={[styles.fieldLabel, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('tasks.field.repeat')}
            </Text>
            <View style={styles.chipRow}>
              {allRepeatTypes.map((r: RepeatType) => (
                <Chip
                  key={r}
                  selected={task.repeat === r}
                  onPress={() => update({ repeat: r })}
                >
                  {t(`tasks.repeat.${r}` as Parameters<typeof t>[0])}
                </Chip>
              ))}
            </View>
            {task.repeat === 'custom' && (
              <View style={[styles.chipRow, { marginTop: spacing.sm }]}>
                {weekDays.map((day) => (
                  <Pressable
                    key={day}
                    onPress={() => toggleRepeatDay(day)}
                    style={[
                      styles.dayChip,
                      {
                        backgroundColor: (task.repeatDays ?? []).includes(day) ? theme.primary[500] : theme.surfaceSecondary,
                        borderColor: (task.repeatDays ?? []).includes(day) ? theme.primary[500] : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: (task.repeatDays ?? []).includes(day) ? '#FFFFFF' : theme.text.secondary,
                          fontFamily: typography.fontFamilySemiBold,
                        },
                      ]}
                    >
                      {weekLabels[day]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          {/* Notes */}
          <View style={styles.fieldGap}>
            <Input
              value={task.notes ?? ''}
              onChangeText={(v) => update({ notes: v })}
              placeholder={t('tasks.field.notes')}
              label={t('tasks.field.notes')}
              multiline
              numberOfLines={3}
            />
          </View>

          {/* Actions */}
          <View style={[styles.actions, { marginTop: spacing.lg }]}>
            {isEditing && onDelete && (
              <Button variant="danger" onPress={handleDelete} icon={<Trash2 size={18} color="#FFFFFF" />}>
                {t('common.delete')}
              </Button>
            )}
            <View style={{ flex: 1 }} />
            <Button variant="ghost" onPress={onClose}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              onPress={handleSave}
              disabled={!task.title.trim()}
              loading={saving}
              icon={<Check size={18} color="#FFFFFF" />}
            >
              {t('common.save')}
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  fieldGap: {
    marginTop: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rowStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: typography.sizes.sm,
    marginBottom: spacing.xs,
  },
  fieldHint: {
    fontSize: typography.sizes.xs,
    marginBottom: spacing.xs,
  },
  alarmHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  alarmFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  dateInput: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  textInput: {
    flex: 1,
    fontSize: typography.sizes.md,
    paddingVertical: spacing.sm,
  },
  estimateSuggestion: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  estimateSuggestionText: {
    fontSize: typography.sizes.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  dependencyRow: {
    flexDirection: 'row',
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  tagInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
  },
  tagPillText: {
    fontSize: typography.sizes.sm,
  },
  subtaskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  subtaskCheckbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtaskText: {
    flex: 1,
    fontSize: typography.sizes.sm,
  },
  dayChip: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: {
    fontSize: typography.sizes.xs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
