import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { FolderKanban } from 'lucide-react-native';
import { useAuth, useTheme } from '@/src/context';
import { useI18n } from '@/src/i18n';
import { projectRepository, taskRepository } from '@/src/storage';
import type { Project, Task } from '@/src/storage/entities';
import { Card, Chip, EmptyState, FAB, LoadingState, ProjectCard, ProjectFormModal, ScreenHeader } from '@/src/components';
import { bottomSpace, iconSize, spacing } from '@/src/theme';

export default function ProjectsScreen() {
  const { dataVersion } = useAuth();
  const { theme } = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<'active' | 'archived'>('active');
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [formVisible, setFormVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const lastLoadedDataVersion = useRef(dataVersion);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [storedProjects, storedTasks] = await Promise.all([
        projectRepository.getAll(),
        taskRepository.getAll(),
      ]);
      setProjects(storedProjects);
      setTasks(storedTasks);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : String(error));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => {
    if (lastLoadedDataVersion.current === dataVersion) return;
    lastLoadedDataVersion.current = dataVersion;
    void load();
  }, [dataVersion, load]);

  const showError = (error: unknown) => {
    Alert.alert(t('common.error'), error instanceof Error ? error.message : String(error));
  };

  const saveProject = async (project: Project) => {
    try {
      if (projects.some((item) => item.id === project.id)) {
        await projectRepository.update(project.id, project);
      } else {
        await projectRepository.create(project);
      }
      setFormVisible(false);
      setEditingProject(null);
      await load();
    } catch (error) {
      showError(error);
    }
  };

  const toggleArchive = async (project: Project) => {
    try {
      await projectRepository.update(project.id, {
        status: project.status === 'archived' ? 'active' : 'archived',
      });
      await load();
    } catch (error) {
      showError(error);
    }
  };

  const deleteProject = (project: Project) => {
    Alert.alert(t('common.delete'), project.title, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await projectRepository.delete(project.id);
            for (const task of tasks.filter((item) => item.projectId === project.id)) {
              await taskRepository.update(task.id, { projectId: undefined });
            }
            await load();
          } catch (error) {
            showError(error);
          }
        },
      },
    ]);
  };

  const visibleProjects = projects.filter((project) => project.status === filter);

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <ScreenHeader title={t('projects.tab')} />
        <LoadingState label={t('common.loading')} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScreenHeader title={t('projects.tab')} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => {
          setRefreshing(true);
          void load();
        }} />}
      >
        <View style={styles.filters}>
          <Chip selected={filter === 'active'} onPress={() => setFilter('active')}>
            {t('projects.filterActive')}
          </Chip>
          <Chip selected={filter === 'archived'} onPress={() => setFilter('archived')}>
            {t('projects.filterArchived')}
          </Chip>
        </View>

        {loadError ? (
          <Card>
            <EmptyState
              icon={<FolderKanban size={iconSize.hero} color={theme.error} />}
              title={t('common.error')}
              description={loadError}
            />
          </Card>
        ) : visibleProjects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban size={iconSize.hero} color={theme.text.tertiary} />}
            title={t('projects.empty')}
            description={t('projects.emptyDesc')}
          />
        ) : visibleProjects.map((project) => (
          <ProjectCard
            key={project.id}
            project={project}
            tasks={tasks}
            onPress={() => router.push(`/projects/${project.id}`)}
            onEdit={() => {
              setEditingProject(project);
              setFormVisible(true);
            }}
            onArchive={() => void toggleArchive(project)}
            onDelete={() => deleteProject(project)}
          />
        ))}
        <View style={styles.bottomSpace} />
      </ScrollView>

      <FAB onPress={() => {
        setEditingProject(null);
        setFormVisible(true);
      }} />
      <ProjectFormModal
        visible={formVisible}
        project={editingProject}
        onClose={() => {
          setFormVisible(false);
          setEditingProject(null);
        }}
        onSave={saveProject}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: bottomSpace.fab,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  bottomSpace: {
    height: bottomSpace.fab,
  },
});
