import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Archive, CalendarDays, Check, Circle, Pencil, RotateCcw, Search } from 'lucide-react-native';
import { useTheme } from '@/src/context';
import { useI18n } from '@/src/i18n';
import { projectRepository, taskRepository } from '@/src/storage';
import type { Project, Task, TaskStatus } from '@/src/storage/entities';
import { ScreenHeader, Card, Chip, EmptyState, FAB, Input, LoadingState, ProgressBar, ProjectFormModal, TaskFormModal } from '@/src/components';
import { spacing, typography, iconSize } from '@/src/theme';
import { createDefaultTask, completeRepeatingTask, getSubtaskProgress, getUnmetDependencies, priorityColors } from '@/src/utils/taskUtils';
import { getProjectProgress, getProjectTasks } from '@/src/utils/projectUtils';
import { cancelTaskReminders, scheduleTaskReminders } from '@/src/notifications';

type TaskFilter = 'all' | 'pending' | 'in_progress' | 'done';

export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useTheme();
  const { t } = useI18n();
  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>('all');
  const [search, setSearch] = useState('');
  const [initialTask, setInitialTask] = useState<Task>(() => createDefaultTask({ projectId: id }));

  const load = useCallback(async () => {
    try {
      const [storedProject, allTasks] = await Promise.all([
        projectRepository.getById(id),
        taskRepository.getAll(),
      ]);
      setProject(storedProject);
      setTasks(allTasks);
    } catch (error) {
      Alert.alert(t('common.error'), error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  const projectTasks = useMemo(() => getProjectTasks(id, tasks), [id, tasks]);
  const visibleTasks = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return projectTasks.filter((task) => {
      const matchesStatus = filter === 'all' || task.status === filter;
      const matchesSearch = !query || task.title.toLocaleLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    }).sort((a, b) => {
      const aDone = a.status === 'done';
      const bDone = b.status === 'done';
      if (aDone !== bDone) return Number(aDone) - Number(bDone);
      const priority: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };
      return priority[a.priority] - priority[b.priority] || a.date.localeCompare(b.date);
    });
  }, [filter, projectTasks, search]);

  const handleSaveTask = async (task: Task) => {
    const saved = await taskRepository.create({ ...task, projectId: id });
    try {
      await scheduleTaskReminders(saved);
    } catch {
      // Local task creation should not fail when notifications are unavailable.
    }
    await load();
    return true;
  };

  const handleCompleteTask = async (task: Task) => {
    if (task.status === 'done') {
      const restored = await taskRepository.update(task.id, { status: 'pending', completedAt: undefined });
      if (restored) {
        try {
          await scheduleTaskReminders(restored);
        } catch {
          // Notifications are optional; the task is already saved.
        }
      }
    } else {
      const blockers = getUnmetDependencies(task, tasks);
      if (blockers.length > 0) {
        Alert.alert(
          t('tasks.blockedTitle'),
          `${t('tasks.blockedMsg')} ${blockers.map((item) => item.title).join('، ')}`,
        );
        return;
      }
      const { completed, nextOccurrence } = completeRepeatingTask(task);
      await taskRepository.update(task.id, completed);
      if (nextOccurrence) {
        await taskRepository.create({ ...nextOccurrence, projectId: id });
        try {
          await scheduleTaskReminders(nextOccurrence);
        } catch {
          // Notifications are optional; the task is already saved.
        }
      }
      try {
        await cancelTaskReminders(task.id);
      } catch {
        // Notifications are optional; the task is already saved.
      }
    }
    await load();
  };

  const handleSaveProject = async (updated: Project) => {
    await projectRepository.update(id, updated);
    setShowProjectForm(false);
    await load();
  };

  const toggleArchive = async () => {
    if (!project) return;
    await projectRepository.update(project.id, {
      status: project.status === 'archived' ? 'active' : 'archived',
    });
    await load();
  };

  if (loading) {
    return <View style={[styles.container, { backgroundColor: theme.background }]}><LoadingState label={t('common.loading')} /></View>;
  }

  if (!project) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ScreenHeader title={t('projects.empty')} onBack={() => router.back()} />
        <EmptyState
          icon={<Archive size={iconSize.hero} color={theme.text.tertiary} />}
          title={t('projects.empty')}
          description={t('projects.emptyDesc')}
        />
      </View>
    );
  }

  const progress = getProjectProgress(projectTasks);
  const headerActions = (
    <View style={styles.headerActions}>
      <Pressable onPress={() => setShowProjectForm(true)} hitSlop={8} accessibilityRole="button">
        <Pencil size={20} color={theme.text.secondary} />
      </Pressable>
      <Pressable onPress={() => void toggleArchive()} hitSlop={8} accessibilityRole="button">
        {project.status === 'archived'
          ? <RotateCcw size={20} color={theme.primary[500]} />
          : <Archive size={20} color={theme.primary[500]} />}
      </Pressable>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader title={project.title} onBack={() => router.back()} right={headerActions} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.summary}>
          {project.description ? (
            <Text style={[styles.description, { color: theme.text.secondary, fontFamily: typography.fontFamily }]}>
              {project.description}
            </Text>
          ) : null}
          {project.deadline ? (
            <View style={styles.deadline}>
              <CalendarDays size={16} color={theme.text.tertiary} />
              <Text style={[styles.meta, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                {project.deadline}
              </Text>
            </View>
          ) : null}
          <View style={styles.progressRow}>
            <Text style={[styles.meta, { color: theme.text.secondary, fontFamily: typography.fontFamilySemiBold }]}>
              {t('projects.tab')} · {projectTasks.filter((task) => task.status === 'done').length}/{projectTasks.filter((task) => task.status !== 'cancelled').length} {t('projects.tasksCompleted')}
            </Text>
            <Text style={[styles.percent, { color: theme.primary[500], fontFamily: typography.fontFamilyBold }]}>
              {progress}%
            </Text>
          </View>
          <ProgressBar progress={progress} height={9} />
        </Card>

        <Input
          value={search}
          onChangeText={setSearch}
          placeholder={t('projects.search')}
          leftIcon={<Search size={16} color={theme.text.tertiary} />}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
          {([
            ['all', t('projects.filterAll')],
            ['pending', t('projects.status.todo')],
            ['in_progress', t('projects.status.inProgress')],
            ['done', t('projects.status.done')],
          ] as const).map(([key, label]) => (
            <Chip key={key} selected={filter === key} onPress={() => setFilter(key)}>{label}</Chip>
          ))}
        </ScrollView>

        {visibleTasks.length === 0 ? (
          <EmptyState
            icon={<Check size={iconSize.hero} color={theme.text.tertiary} />}
            title={projectTasks.length === 0 ? t('projects.noTasks') : t('tasks.noResults')}
            description={projectTasks.length === 0 ? t('projects.noTasksDesc') : t('tasks.noResultsDesc')}
          />
        ) : visibleTasks.map((task) => (
          <ProjectTaskRow
            key={task.id}
            task={task}
            onOpen={() => router.push(`/tasks/${task.id}`)}
            onComplete={() => void handleCompleteTask(task)}
          />
        ))}
        <View style={styles.bottomSpace} />
      </ScrollView>

      {project.status === 'active' ? (
        <FAB
          onPress={() => {
            setInitialTask(createDefaultTask({ projectId: id }));
            setShowTaskForm(true);
          }}
          accessibilityLabel={t('projects.addTask')}
        />
      ) : null}
      <TaskFormModal
        visible={showTaskForm}
        initialTask={initialTask}
        onClose={() => setShowTaskForm(false)}
        onSave={handleSaveTask}
      />
      <ProjectFormModal
        visible={showProjectForm}
        project={project}
        onClose={() => setShowProjectForm(false)}
        onSave={handleSaveProject}
      />
    </View>
  );
}

function ProjectTaskRow({ task, onOpen, onComplete }: { task: Task; onOpen: () => void; onComplete: () => void }) {
  const { theme } = useTheme();
  const { t } = useI18n();
  const done = task.status === 'done';
  const subtaskProgress = getSubtaskProgress(task);
  const priorityColor = priorityColors[task.priority][theme.isDark ? 'dark' : 'light'];
  const priorityKey = task.priority === 'high'
    ? 'tasks.priority.high'
    : task.priority === 'medium'
      ? 'tasks.priority.medium'
      : 'tasks.priority.low';

  const statusLabel: Record<TaskStatus, string> = {
    pending: t('projects.status.todo'),
    in_progress: t('projects.status.inProgress'),
    done: t('projects.status.done'),
    postponed: t('tasks.status.postponed'),
    cancelled: t('tasks.status.cancelled'),
  };

  return (
    <Card style={styles.taskCard}>
      <Pressable onPress={onComplete} hitSlop={8} accessibilityRole="button" accessibilityLabel={statusLabel[done ? 'done' : task.status]}>
        {done
          ? <Check size={20} color={theme.success} />
          : <Circle size={20} color={theme.text.tertiary} />}
      </Pressable>
      <Pressable onPress={onOpen} style={styles.taskContent}>
        <Text
          numberOfLines={2}
          style={[
            styles.taskTitle,
            { color: done ? theme.text.tertiary : theme.text.primary, fontFamily: typography.fontFamilySemiBold },
            done && styles.completedTask,
          ]}
        >
          {task.title}
        </Text>
        <View style={styles.taskMeta}>
          <Text style={[styles.meta, { color: priorityColor, fontFamily: typography.fontFamilySemiBold }]}>
            {t(priorityKey)}
          </Text>
          <Text style={[styles.meta, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
            {task.deadline ?? task.date}
          </Text>
          <Text style={[styles.meta, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
            {statusLabel[task.status]}
          </Text>
        </View>
        {task.subtasks.length > 0 ? (
          <View style={styles.subtaskProgress}>
            <ProgressBar progress={subtaskProgress} height={4} />
            <Text style={[styles.meta, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
              {task.subtasks.filter((item) => item.done).length}/{task.subtasks.length}
            </Text>
          </View>
        ) : null}
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  summary: {
    gap: spacing.sm,
  },
  description: {
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * 1.65,
  },
  deadline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  meta: {
    fontSize: typography.sizes.xs,
  },
  percent: {
    fontSize: typography.sizes.md,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingBottom: spacing.xs,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  taskContent: {
    flex: 1,
    gap: spacing.xs,
  },
  taskTitle: {
    fontSize: typography.sizes.md,
  },
  completedTask: {
    textDecorationLine: 'line-through',
  },
  taskMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  subtaskProgress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  bottomSpace: {
    height: spacing.xxl * 3,
  },
});
