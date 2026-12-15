import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Archive, CalendarDays, FolderKanban, Pencil, RotateCcw, Trash2 } from 'lucide-react-native';
import type { Project, Task } from '@/src/storage/entities';
import { useTheme } from '@/src/context';
import { useI18n } from '@/src/i18n';
import { iconSize, radius, spacing, typography } from '@/src/theme';
import { getProjectProgress } from '@/src/utils/projectUtils';
import { Card } from './Card';
import { ProgressBar } from './ProgressBar';

interface ProjectCardProps {
  project: Project;
  tasks: Task[];
  onPress: () => void;
  onEdit: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function ProjectCard({ project, tasks, onPress, onEdit, onArchive, onDelete }: ProjectCardProps) {
  const { theme } = useTheme();
  const { t } = useI18n();
  const linkedTasks = tasks.filter((task) => task.projectId === project.id);
  const progress = getProjectProgress(linkedTasks);
  const progressTasks = linkedTasks.filter((task) => task.status !== 'cancelled');
  const completed = progressTasks.filter((task) => task.status === 'done').length;
  const isArchived = project.status === 'archived';

  return (
    <Card style={styles.card}>
      <Pressable onPress={onPress} accessibilityRole="button">
        <View style={styles.titleRow}>
          <View style={[styles.icon, { backgroundColor: theme.primary[500] + '20' }]}>
            <FolderKanban color={theme.primary[500]} size={iconSize.lg} />
          </View>
          <View style={styles.titleArea}>
            <Text
              numberOfLines={2}
              style={[styles.title, { color: theme.text.primary, fontFamily: typography.fontFamilyBold }]}
            >
              {project.title}
            </Text>
            <Text style={[styles.meta, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
              {isArchived ? t('projects.archived') : t('projects.active')}
            </Text>
          </View>
          <Text style={[styles.percent, { color: theme.primary[500], fontFamily: typography.fontFamilyBold }]}>
            {progress}%
          </Text>
        </View>

        {project.description ? (
          <Text
            numberOfLines={2}
            style={[styles.description, { color: theme.text.secondary, fontFamily: typography.fontFamily }]}
          >
            {project.description}
          </Text>
        ) : null}

        <ProgressBar progress={progress} height={7} />

        <View style={styles.infoRow}>
          <Text style={[styles.info, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
            {completed}/{progressTasks.length} {t('projects.tasksCompleted')}
          </Text>
          {project.deadline ? (
            <View style={styles.deadline}>
              <CalendarDays size={14} color={theme.text.tertiary} />
              <Text style={[styles.info, { color: theme.text.tertiary, fontFamily: typography.fontFamily }]}>
                {project.deadline}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>

      <View style={[styles.actions, { borderTopColor: theme.border }]}>
        <Pressable onPress={onEdit} style={styles.action} accessibilityRole="button">
          <Pencil size={15} color={theme.text.secondary} />
          <Text style={[styles.actionText, { color: theme.text.secondary, fontFamily: typography.fontFamily }]}>
            {t('common.edit')}
          </Text>
        </Pressable>
        <Pressable onPress={onArchive} style={styles.action} accessibilityRole="button">
          {isArchived ? <RotateCcw size={15} color={theme.primary[500]} /> : <Archive size={15} color={theme.primary[500]} />}
          <Text style={[styles.actionText, { color: theme.primary[500], fontFamily: typography.fontFamily }]}>
            {isArchived ? t('projects.restore') : t('projects.archive')}
          </Text>
        </Pressable>
        <Pressable onPress={onDelete} style={styles.action} accessibilityRole="button">
          <Trash2 size={15} color={theme.error} />
          <Text style={[styles.actionText, { color: theme.error, fontFamily: typography.fontFamily }]}>
            {t('common.delete')}
          </Text>
        </Pressable>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleArea: {
    flex: 1,
  },
  title: {
    fontSize: typography.sizes.md,
  },
  meta: {
    fontSize: typography.sizes.xs,
    marginTop: 2,
  },
  percent: {
    fontSize: typography.sizes.lg,
  },
  description: {
    fontSize: typography.sizes.sm,
    lineHeight: typography.sizes.sm * 1.6,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  info: {
    fontSize: typography.sizes.xs,
  },
  deadline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: spacing.sm,
  },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: spacing.xs,
  },
  actionText: {
    fontSize: typography.sizes.xs,
  },
});
