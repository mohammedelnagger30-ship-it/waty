import type { Task } from '@/src/storage/entities';

export function getProjectTasks(projectId: string, tasks: Task[]): Task[] {
  return tasks.filter((task) => task.projectId === projectId);
}

export function getProjectProgress(tasks: Task[]): number {
  const activeTasks = tasks.filter((task) => task.status !== 'cancelled');
  if (activeTasks.length === 0) return 0;
  const completed = activeTasks.filter((task) => task.status === 'done').length;
  return Math.round((completed / activeTasks.length) * 100);
}
