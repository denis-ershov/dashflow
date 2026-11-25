import type { ItemKind } from '@/core/items';
import type { TaskProviderId, UnifiedTaskStatus } from '@/core/tasks/providers';

export type TodoPriority = 'low' | 'medium' | 'high';
export type TodoFilter = 'all' | 'active' | 'completed';
export type TodoTab = 'todos' | 'habits';
export type TodoViewMode = 'list' | 'kanban' | 'timeline' | 'compact';
export type TodoSourceFilter = 'all' | 'local' | TaskProviderId;

export interface TodoItem {
  id: string;
  kind: ItemKind;
  text: string;
  url?: string;
  completed: boolean;
  status: UnifiedTaskStatus;
  priority: TodoPriority;
  createdAt?: number;
  dueAt?: string;
  source?: 'local' | TaskProviderId;
  sourceLabel?: string;
  externalId?: string;
  connectionId?: string;
  project?: string;
}

export interface HabitItem {
  id: string;
  title: string;
  /** История выполнения в формате 'YYYY-MM-DD': boolean */
  history: Record<string, boolean>;
  createdAt?: number;
}

export type TodoSortBy = 'date' | 'priority' | 'text';
export type TodoDensity = 'compact' | 'comfortable';

export interface TodoSettings {
  filter?: TodoFilter;
  defaultPriority?: TodoPriority;
  defaultTab?: TodoTab;
  viewMode?: TodoViewMode;
  sourceFilter?: TodoSourceFilter;
  showProgress?: boolean;
  sortBy?: TodoSortBy;
  hideCompleted?: boolean;
  density?: TodoDensity;
}
