export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'in_progress' | 'done' | 'postponed' | 'cancelled';
export type TaskCategory = 'work' | 'study' | 'health' | 'personal' | 'family' | 'finance' | 'custom';
export type RepeatType = 'none' | 'daily' | 'weekly' | 'monthly' | 'custom';
export type GoalStatus = 'active' | 'completed' | 'paused';
export type GoalType = 'short' | 'mid' | 'long';
export type GoalProgressMode = 'auto' | 'manual';
export type ProjectStatus = 'active' | 'archived';
export type HabitFrequency = 'daily' | 'weekly' | 'custom';
export type ReviewMood = 'great' | 'good' | 'okay' | 'bad';
export type TaskDifficulty = 'easy' | 'medium' | 'hard';
export type PaletteId = 'indigo' | 'ocean' | 'emerald' | 'amber' | 'rose' | 'slate';

export interface Milestone {
  id: string;
  title: string;
  targetValue?: number;
  currentValue?: number;
  done: boolean;
  date?: string;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  priority: TaskPriority;
  status: TaskStatus;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  estimatedMinutes?: number;
  deadline?: string; // YYYY-MM-DD
  category: TaskCategory;
  customCategory?: string;
  tags: string[];
  subtasks: Subtask[];
  repeat: RepeatType;
  repeatDays?: number[]; // 0-6 for custom weekly
  notes?: string;
  goalId?: string;
  planId?: string;
  projectId?: string;
  actualMinutes: number; // tracked focus time
  pomodoroSessions: number;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  originalDate?: string; // for postponed tasks
  rolloverCount?: number; // how many times auto-rolled over
  isMIT?: boolean; // Most Important Task flag
  /** Manual order for the Today list. Tasks without an order keep time sorting. */
  order?: number;
  /** Task ids that must be completed before this task can be marked done. */
  dependsOn?: string[];
  reminderOffsets?: ReminderOffset[]; // per-task overrides; undefined = use global defaults, [] = none
  reminderCustomMinutes?: number; // used when 'custom' is selected
  /** Alarm tone used for the "at time" reminder. Falls back to global setting. */
  alarmSound?: AlarmSoundId;
  /** Optional completion difficulty; used to improve estimates, never as a score. */
  completionDifficulty?: TaskDifficulty;
  /** Lightweight context label such as home, work or on-the-go. */
  contextLabel?: string;
  /** Links an auto-generated occurrence to its recurring definition. */
  recurringPlanId?: string;
}

/** A reusable task recipe for routines and repeated work. */
export interface TaskTemplate {
  id: string;
  title: string;
  description?: string;
  category: TaskCategory;
  priority: TaskPriority;
  estimatedMinutes?: number;
  tags: string[];
  subtaskTitles: string[];
  repeat: RepeatType;
  isMIT?: boolean;
  reminderOffsets?: ReminderOffset[];
  reminderCustomMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Goal {
  id: string;
  title: string;
  description?: string;
  motivation?: string;
  category: TaskCategory;
  status: GoalStatus;
  type: GoalType;
  targetDate?: string;
  targetValue?: number;
  targetUnit?: string;
  currentValue?: number;
  progress: number;
  progressMode: GoalProgressMode;
  milestones: Milestone[];
  color?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlanPhase {
  id: string;
  title: string;
  startDate: string;
  endDate?: string;
  taskIds: string[];
}

export interface Plan {
  id: string;
  title: string;
  description?: string;
  goalId?: string;
  startDate: string;
  endDate?: string;
  type: 'weekly' | 'monthly' | 'custom';
  phases: PlanPhase[];
  taskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  description?: string;
  deadline?: string;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
}

export type RecurringPlanMode = 'weekdays' | 'interval';

/**
 * A task that repeats forever until the user stops it. No end date: the
 * schedule is expressed by weekdays or by an every-N-days interval.
 */
export interface RecurringPlan {
  id: string;
  title: string;
  mode: RecurringPlanMode;
  /** 0=Sunday .. 6=Saturday; used when mode is 'weekdays'. */
  weekdays?: number[];
  /** 1=daily, 2=every other day, ...; used when mode is 'interval'. */
  intervalDays?: number;
  /** First eligible day and interval anchor (YYYY-MM-DD). */
  anchorDate: string;
  time?: string;
  priority: TaskPriority;
  category: TaskCategory;
  estimatedMinutes?: number;
  tags: string[];
  subtaskTitles: string[];
  reminderOffsets?: ReminderOffset[];
  reminderCustomMinutes?: number;
  goalId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  title: string;
  description?: string;
  contextCue?: string;
  minimumAction?: string;
  frequency: HabitFrequency;
  customDays?: number[];
  streak: number;
  bestStreak: number;
  lastCompletedDate?: string;
  completedDates: string[];
  color?: string;
  reminderTime?: string;
  icon?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyReview {
  id: string;
  date: string; // YYYY-MM-DD
  mood: ReviewMood;
  whatWentWell?: string;
  whatToImprove?: string;
  note?: string;
  completedTaskIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedFilter {
  id: string;
  name: string;
  search: string;
  category: TaskCategory | 'all';
  priority: TaskPriority | 'all';
  status: TaskStatus | 'all';
  sort: 'date' | 'priority' | 'title' | 'status';
}

export interface Settings {
  id: string;
  language: 'ar' | 'en';
  theme: 'light' | 'dark' | 'system';
  colorPalette: PaletteId;
  notificationsEnabled: boolean;
  reminderTime?: string; // HH:mm
  weekStartsOn: 0 | 1; // 0=Sunday, 1=Monday
  autoRolloverEnabled: boolean;
  showHijriDate: boolean;
  simpleModeEnabled: boolean;
  /** User-chosen font multiplier, persisted across restarts (0.9 / 1 / 1.15). */
  fontScaleMultiplier?: number;
  focusMinutes?: number;
  breakMinutes?: number;
  longBreakMinutes?: number;
  autoStartNextPhase?: boolean;
  /** Weekly targets used by the.stats goal rings. */
  weeklyTaskGoal?: number;
  weeklyFocusGoal?: number;
  /** Named filter presets saved from the Tasks screen. */
  savedFilters?: SavedFilter[];
  /** Ordered tab names used by the bottom navigation. */
  tabOrder?: string[];
  /** Cloud last-write-wins timestamp. */
  updatedAt?: string;
}

export type ReminderOffset = 'at_time' | '5' | '10' | '15' | '30' | '60' | 'custom';

/** Loud alarm tones bundled as local Android notification sounds. */
export type AlarmSoundId = 'bell' | 'digital' | 'siren' | 'chime' | 'pulse';

export interface TaskReminder {
  id: string;
  taskId: string;
  offset: ReminderOffset; // 'at_time' or minutes before as string
  customMinutes?: number; // when offset is 'custom'
  scheduledId?: string; // expo-notifications identifier
}

export interface NotificationSettings {
  id: string;
  enabled: boolean;
  defaultReminders: ReminderOffset[];
  morningSummaryEnabled: boolean;
  morningSummaryTime: string; // HH:mm
  eveningReviewEnabled: boolean;
  eveningReviewTime: string; // HH:mm
  overdueReminderEnabled: boolean;
  overdueReminderTime: string; // HH:mm for daily overdue check
  quietHoursEnabled: boolean;
  quietHoursStart: string; // HH:mm
  quietHoursEnd: string; // HH:mm
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  dailyHabitReminderEnabled: boolean;
  habitReminderTime: string; // HH:mm
  // Smart nudge: reminds about tasks due today that have no fixed time.
  untimedTaskReminderEnabled: boolean;
  untimedTaskReminderTime: string; // HH:mm
  /** Default alarm tone + vibration signature for task-time reminders. */
  alarmSound?: AlarmSoundId;
  /** Weekly nudge to export a backup. Weekday uses Expo's 1=Sunday convention. */
  weeklyBackupReminderEnabled?: boolean;
  weeklyBackupDay?: number;
  weeklyBackupTime?: string;
  /** Cloud last-write-wins timestamp. */
  updatedAt?: string;
}

export interface PomodoroSession {
  id: string;
  taskId: string;
  durationMinutes: number;
  type: 'focus' | 'break';
  startedAt: string;
  endedAt: string;
}

export interface WeeklyReview {
  id: string;
  weekStart: string; // YYYY-MM-DD (Sunday)
  tasksCompleted: number;
  completionRate: number; // 0-100
  goalProgress: number; // average 0-100
  habitRate: number; // 0-100
  moods: ReviewMood[];
  whatWentWell?: string;
  whatToImprove?: string;
  nextAction?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type EntityType = 'tasks' | 'goals' | 'plans' | 'projects' | 'recurring_plans' | 'habits' | 'reviews' | 'settings' | 'pomodoros' | 'reminders' | 'notif_settings' | 'weekly_reviews' | 'task_templates';
