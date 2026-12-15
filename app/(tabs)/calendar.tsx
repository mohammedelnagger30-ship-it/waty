import { useEffect, useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useAuth, useTheme } from '@/src/context';
import { useI18n } from '@/src/i18n';
import { spacing, typography, radius, iconSize, iconStroke, bottomSpace, useResponsive } from '@/src/theme';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Card } from '@/src/components/Card';
import { FAB } from '@/src/components/FAB';
import { Task } from '@/src/storage/entities';
import { taskRepository } from '@/src/storage';
import { formatDateDisplay } from '@/src/utils/taskUtils';
import { QuickAddModal } from '@/src/components/QuickAddModal';

function getMonthDays(year: number, month: number) {
  const first = new Date(year, month, 1);
  const startWeekday = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

const WEEKDAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function CalendarScreen() {
  const { dataVersion } = useAuth();
  const { theme } = useTheme();
  const responsive = useResponsive();
  const { t, language, isRTL } = useI18n();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [quickAddVisible, setQuickAddVisible] = useState(false);

  useEffect(() => {
    taskRepository.getAll().then(setTasks).catch(() => {});
  }, [dataVersion]);

  const cells = useMemo(
    () => getMonthDays(cursor.year, cursor.month),
    [cursor],
  );

  const tasksByDate = useMemo(() => {
    const map: Record<string, Task[]> = {};
    tasks.forEach((task) => {
      if (!map[task.date]) map[task.date] = [];
      map[task.date].push(task);
    });
    return map;
  }, [tasks]);

  const selectedTasks = selected ? tasksByDate[selected] ?? [] : [];

  const monthLabel = new Date(cursor.year, cursor.month, 1).toLocaleDateString(
    language === 'ar' ? 'ar' : 'en',
    { month: 'long', year: 'numeric' },
  );

  const shiftMonth = (delta: number) => {
    setCursor((prev) => {
      const date = new Date(prev.year, prev.month + delta, 1);
      return { year: date.getFullYear(), month: date.getMonth() };
    });
    setSelected(null);
  };

  const todayKey = toLocalISO(new Date());
  const selectedDate = selected ?? todayKey;

  const addTask = async (task: Task) => {
    await taskRepository.create(task);
    setTasks((current) => [...current, task]);
    setSelected(task.date);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader title={t('calendar.title')} subtitle={t('calendar.subtitle')} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.monthCard}>
          <View style={styles.monthHeader}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              accessibilityRole="button"
              accessibilityLabel={t('calendar.previousMonth')}
              style={styles.navBtn}
            >
              {isRTL ? (
                <ChevronRight size={iconSize.xl} color={theme.text.primary} strokeWidth={iconStroke.regular} />
              ) : (
                <ChevronLeft size={iconSize.xl} color={theme.text.primary} strokeWidth={iconStroke.regular} />
              )}
            </Pressable>
            <Text style={[styles.monthTitle, { color: theme.text.primary, fontFamily: typography.fontFamilyBold }]}>
              {monthLabel}
            </Text>
            <Pressable
              onPress={() => shiftMonth(1)}
              accessibilityRole="button"
              accessibilityLabel={t('calendar.nextMonth')}
              style={styles.navBtn}
            >
              {isRTL ? (
                <ChevronLeft size={iconSize.xl} color={theme.text.primary} strokeWidth={iconStroke.regular} />
              ) : (
                <ChevronRight size={iconSize.xl} color={theme.text.primary} strokeWidth={iconStroke.regular} />
              )}
            </Pressable>
          </View>

          <View
            style={[
              styles.weekRow,
              responsive.isWide && { maxWidth: 7 * 72, alignSelf: 'center' as const },
            ]}
          >
            {(language === 'ar' ? WEEKDAYS : WEEKDAYS_EN).map((day) => (
              <Text key={day} style={[styles.weekday, { color: theme.text.tertiary, fontFamily: typography.fontFamilySemiBold }]}>
                {day}
              </Text>
            ))}
          </View>

          <View
            style={[
              styles.grid,
              responsive.isWide && { maxWidth: 7 * 72, alignSelf: 'center' as const },
            ]}
          >
            {cells.map((date, index) => {
              if (!date) {
                return (
                  <View
                    key={`empty-${index}`}
                    style={[styles.cell, responsive.isWide && { maxWidth: 72 }]}
                  />
                );
              }
              const key = toLocalISO(date);
              const dayTasks = tasksByDate[key] ?? [];
              const isSelected = selected === key;
              const isToday = key === todayKey;
              return (
                <Pressable
                  key={key}
                  onPress={() => setSelected(key)}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatDateDisplay(key, language)}${dayTasks.length ? `, ${dayTasks.length} ${t('today.tasksCount')}` : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  style={[
                    styles.cell,
                    responsive.isWide && { maxWidth: 72 },
                    isToday && { borderColor: theme.primary[500], borderWidth: 1.5 },
                    isSelected && { backgroundColor: theme.primary[500] + '18', borderColor: theme.primary[500], borderWidth: 1.5 },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayNumber,
                      { color: isSelected ? theme.primary[theme.isDark ? 300 : 600] : theme.text.primary, fontFamily: typography.fontFamilySemiBold },
                    ]}
                  >
                    {date.getDate()}
                  </Text>
                  {dayTasks.length > 0 ? (
                    <Text
                      numberOfLines={1}
                      style={[styles.taskCount, { color: theme.primary[isSelected && !theme.isDark ? 700 : 500], fontFamily: typography.fontFamilySemiBold }]}
                    >
                      {dayTasks.length > 9 ? '9+' : dayTasks.length}
                    </Text>
                  ) : (
                    <View style={styles.countSpacer} />
                  )}
                </Pressable>
              );
            })}
          </View>
        </Card>

        {selected && (
          <Card style={styles.tasksCard}>
            <Text style={[styles.selectedTitle, { color: theme.text.primary, fontFamily: typography.fontFamilyBold }]}>
              {formatDateDisplay(selected, language)}
            </Text>
            {selectedTasks.length === 0 ? (
              <Text style={[styles.emptyText, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                {t('calendar.noTasks')}
              </Text>
            ) : (
              selectedTasks.map((task) => (
                <Pressable
                  key={task.id}
                  accessibilityRole="button"
                  accessibilityLabel={task.title}
                  onPress={() => router.push({ pathname: '/tasks/[id]', params: { id: task.id } })}
                  style={[styles.taskRow, { backgroundColor: theme.surfaceSecondary }]}
                >
                  <Text
                    style={[styles.taskTitle, { color: theme.text.primary, fontFamily: typography.fontFamilySemiBold }]}
                    numberOfLines={2}
                  >
                    {task.title}
                  </Text>
                  {task.time ? (
                    <Text style={[styles.taskTime, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                      {task.time}
                    </Text>
                  ) : null}
                </Pressable>
              ))
            )}
          </Card>
        )}
      </ScrollView>

      <FAB onPress={() => setQuickAddVisible(true)} accessibilityLabel={t('calendar.addTask')} />
      <QuickAddModal
        visible={quickAddVisible}
        onClose={() => setQuickAddVisible(false)}
        onAdd={addTask}
        initialDate={selectedDate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: bottomSpace.tab },
  monthCard: { marginBottom: spacing.md },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: { fontSize: typography.sizes.lg },
  weekRow: { flexDirection: 'row', marginBottom: spacing.xs },
  weekday: { flex: 1, textAlign: 'center', fontSize: typography.sizes.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 2,
  },
  dayNumber: { fontSize: typography.sizes.sm },
  taskCount: { fontSize: 10, lineHeight: 12, textAlign: 'center' },
  countSpacer: { height: 12 },
  tasksCard: { marginBottom: spacing.md },
  selectedTitle: { fontSize: typography.sizes.md, marginBottom: spacing.sm },
  emptyText: { fontSize: typography.sizes.sm },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.xs,
  },
  taskTitle: { fontSize: typography.sizes.sm, flex: 1, lineHeight: typography.sizes.sm * 1.65 },
  taskTime: { fontSize: typography.sizes.xs, marginStart: spacing.sm },
});
