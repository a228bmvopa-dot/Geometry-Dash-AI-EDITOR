export type TaskStatus = 'В работе' | 'Сдано' | 'Не сделано' | 'Не требуется';

export type TaskPriority = 'Срочно' | 'Высокий' | 'Средний' | 'Низкий' | 'Закрыто';

export type TaskCategory = 'homework' | 'debt' | 'activity';

export type HomeworkCategoryTab = 'homework' | 'debt' | 'activity';

export type SortMode = 'importance' | 'dueDate' | 'subject';

export type ViewMode = 'table' | 'timeline' | 'subjects';

export type WorkCountBucket = 'inProgress' | 'completed' | 'notDone';

export type TaskGrade = '5' | '4' | '3' | '2' | 'Зачёт' | 'Незачёт';

export interface SubTask {
  id: string;
  title: string;
  done: boolean;
}

export interface HomeworkItem {
  id: string;
  /** ISO YYYY-MM-DD date string or null when no deadline date applies (e.g., already closed) */
  dueDate: string | null;
  subject: string;
  teacher?: string;
  description: string;
  status: TaskStatus;
  /** Separates regular homework (e.g. выучить конспект) from debts/control works (сдать контрольную/практическую) */
  category?: TaskCategory;
  /** Total count of works; null when unspecified (e.g. "несколько презентаций") */
  totalCount: number | null;
  completedCount: number;
  /** Count of works currently in progress (optional for backward compatibility with legacy items) */
  inProgressCount?: number;
  /** Count of works explicitly marked not done (optional for backward compatibility with legacy items) */
  notDoneCount?: number;
  priority: TaskPriority;
  /** Optional academic grade for homework or debt items */
  grade?: TaskGrade | null;
  notes?: string;
  subtasks: SubTask[];
  updatedAt: string;
}

