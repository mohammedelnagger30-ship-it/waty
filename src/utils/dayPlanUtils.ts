import type { Task } from '@/src/storage/entities';
import { todayISODate } from '@/src/storage/repository';

const priorityWeight = { high: 4, medium: 2, low: 1 } as const;

export function buildSmartDayPlan(tasks: Task[], limit = 3, today = todayISODate()): Task[] {
  return tasks
    .filter((task) => task.status !== 'done' && task.status !== 'cancelled')
    .filter((task) => task.date <= today)
    .map((task) => {
      const overdueDays = task.date < today
        ? Math.max(1, Math.round((Date.parse(today) - Date.parse(task.date)) / 86_400_000))
        : 0;
      const deadlineBoost = task.deadline && task.deadline <= today ? 3 : 0;
      const mitBoost = task.isMIT ? 5 : 0;
      const timePenalty = task.estimatedMinutes && task.estimatedMinutes > 90 ? 1 : 0;
      const score =
        priorityWeight[task.priority] * 3 +
        mitBoost +
        deadlineBoost +
        Math.min(overdueDays, 5) +
        (task.time ? 2 : 0) -
        timePenalty;
      return { task, score };
    })
    .sort((a, b) =>
      b.score - a.score ||
      (a.task.time ?? '99:99').localeCompare(b.task.time ?? '99:99') ||
      a.task.title.localeCompare(b.task.title),
    )
    .slice(0, limit)
    .map((item) => item.task);
}
