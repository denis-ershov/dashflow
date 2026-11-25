import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { useTranslation } from '@/core/i18n';
import { isSafeHttpUrl } from '@/core/network/url';
import type { UnifiedTaskStatus } from '@/core/tasks/providers';
import { cn } from '@/ui/lib/cn';
import type { TodoDensity, TodoItem, TodoViewMode } from './types';

interface TaskViewsProps {
  todos: TodoItem[];
  viewMode: TodoViewMode;
  density: TodoDensity;
  onToggle: (todo: TodoItem) => void;
  onChangeStatus: (todo: TodoItem, status: UnifiedTaskStatus) => void;
  onDelete: (todo: TodoItem) => void;
}

const PRIORITY_COLOR: Record<TodoItem['priority'], string> = {
  low: 'text-info',
  medium: 'text-warning',
  high: 'text-danger',
};

const COLUMNS: readonly UnifiedTaskStatus[] = ['todo', 'doing', 'done'] as const;

function formatDueShort(dueAt?: string): string | null {
  if (!dueAt) return null;
  const parsed = Date.parse(dueAt);
  if (Number.isNaN(parsed)) return dueAt.slice(0, 10);
  return new Date(parsed).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function classifyDueGroup(todo: TodoItem, nowMs: number): 'overdue' | 'today' | 'week' | 'later' | 'done' {
  if (todo.completed || todo.status === 'done') return 'done';
  if (!todo.dueAt) return 'later';
  const ts = Date.parse(todo.dueAt);
  if (Number.isNaN(ts)) return 'later';
  const startOfToday = new Date(nowMs);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = startOfToday.getTime() + 86_400_000;
  const endOfWeek = startOfToday.getTime() + 7 * 86_400_000;
  if (ts < startOfToday.getTime()) return 'overdue';
  if (ts < endOfToday) return 'today';
  if (ts < endOfWeek) return 'week';
  return 'later';
}

export const TaskViews: React.FC<TaskViewsProps> = ({
  todos,
  viewMode,
  density,
  onToggle,
  onChangeStatus,
  onDelete,
}) => {
  const { t: tr } = useTranslation();

  const renderTaskRow = (todo: TodoItem, isCompact: boolean) => {
    const dueLabel = formatDueShort(todo.dueAt);
    const isExternal = todo.source && todo.source !== 'local';
    return (
      <div
        key={todo.id}
        data-search-item={todo.id}
        tabIndex={-1}
        className={cn(
          'group flex items-center justify-between gap-2 bg-surface/60 hover:bg-surface border border-line hover:border-line-hover transition-colors',
          isCompact ? 'py-1 px-2 rounded-sm' : 'p-2 rounded-md',
        )}
      >
        <button
          type="button"
          onClick={() => onToggle(todo)}
          aria-label={tr('todo.toggleTask', { text: todo.text })}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
        >
          {todo.completed ? (
            <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
          ) : todo.status === 'doing' ? (
            <Clock className="w-4 h-4 text-primary shrink-0" />
          ) : (
            <Circle className={cn('w-4 h-4 shrink-0', PRIORITY_COLOR[todo.priority])} />
          )}
          <span className="flex min-w-0 flex-col items-start">
            <span
              className={cn(
                'max-w-full truncate text-xs font-medium',
                todo.completed ? 'text-fg-muted line-through' : 'text-fg',
              )}
            >
              {todo.text}
            </span>
            {!isCompact && (isExternal || dueLabel || todo.kind !== 'task') && (
              <span className="flex flex-wrap items-center gap-2 text-2xs text-fg-muted">
                {isExternal && (
                  <span className="px-1 rounded-xs bg-surface-hover border border-line text-fg">
                    {todo.sourceLabel || todo.source}
                  </span>
                )}
                {dueLabel && (
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock aria-hidden="true" className="w-3 h-3" />
                    {dueLabel}
                  </span>
                )}
                {todo.kind !== 'task' && (
                  <span>{tr(`commandPalette.kinds.${todo.kind}`)}</span>
                )}
              </span>
            )}
          </span>
        </button>

        {todo.url && isSafeHttpUrl(todo.url) && (
          <a
            href={todo.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={tr('todo.openMaterial', { title: todo.text })}
            className="flex items-center justify-center w-8 h-8 shrink-0 rounded-sm text-fg-muted hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
          >
            <ExternalLink aria-hidden="true" className="w-4 h-4" />
          </a>
        )}

        {!isExternal && (
          <button
            type="button"
            aria-label={tr('todo.deleteTask', { text: todo.text })}
            onClick={() => onDelete(todo)}
            className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 text-fg-dim hover:text-danger rounded-sm transition-opacity cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    );
  };

  if (viewMode === 'kanban') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        {COLUMNS.map((col, colIndex) => {
          const colItems = todos.filter((item) => item.status === col);
          return (
            <div
              key={col}
              className="flex flex-col gap-2 p-2 rounded-md bg-canvas/50 border border-line min-w-0"
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-line/60">
                <span className="text-xs font-semibold text-fg truncate">
                  {tr(`todo.columns.${col}`)}
                </span>
                <span className="text-2xs font-semibold text-fg-muted px-1 rounded-xs bg-surface border border-line">
                  {colItems.length}
                </span>
              </div>

              <div className="flex flex-col gap-2">
                {colItems.map((todo) => {
                  const prevCol = COLUMNS[colIndex - 1];
                  const nextCol = COLUMNS[colIndex + 1];
                  const isExternal = todo.source && todo.source !== 'local';
                  const dueLabel = formatDueShort(todo.dueAt);

                  return (
                    <div
                      key={todo.id}
                      className="flex flex-col gap-1 p-2 rounded-sm bg-surface border border-line hover:border-line-hover transition-colors"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <span
                          className={cn(
                            'text-xs font-medium leading-snug wrap-anywhere',
                            todo.completed ? 'text-fg-muted line-through' : 'text-fg',
                          )}
                        >
                          {todo.text}
                        </span>
                        {todo.url && isSafeHttpUrl(todo.url) && (
                          <a
                            href={todo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={tr('todo.openMaterial', { title: todo.text })}
                            className="p-1 text-fg-muted hover:text-primary shrink-0"
                          >
                            <ExternalLink aria-hidden="true" className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 pt-1">
                        <div className="flex items-center gap-1 min-w-0">
                          {isExternal && (
                            <span className="text-2xs px-1 rounded-xs bg-surface-hover border border-line text-fg-muted truncate">
                              {todo.sourceLabel || todo.source}
                            </span>
                          )}
                          {dueLabel && (
                            <span className="text-2xs text-fg-muted">{dueLabel}</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          {prevCol && (
                            <button
                              type="button"
                              aria-label={tr(`todo.columns.${prevCol}`)}
                              onClick={() => onChangeStatus(todo, prevCol)}
                              className="p-1 rounded-xs text-fg-muted hover:text-fg hover:bg-surface-hover cursor-pointer"
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                          )}
                          {nextCol && (
                            <button
                              type="button"
                              aria-label={tr(`todo.columns.${nextCol}`)}
                              onClick={() => onChangeStatus(todo, nextCol)}
                              className="p-1 rounded-xs text-fg-muted hover:text-primary hover:bg-surface-hover cursor-pointer"
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (viewMode === 'timeline') {
    const nowMs = Date.now();
    const groups: Array<'overdue' | 'today' | 'week' | 'later' | 'done'> = [
      'overdue',
      'today',
      'week',
      'later',
      'done',
    ];
    return (
      <div className="flex flex-col gap-3">
        {groups.map((group) => {
          const items = todos.filter((item) => classifyDueGroup(item, nowMs) === group);
          if (items.length === 0) return null;
          return (
            <div key={group} className="flex flex-col gap-1">
              <div className="flex items-center justify-between px-1">
                <span
                  className={cn(
                    'text-2xs font-semibold uppercase tracking-wide',
                    group === 'overdue' ? 'text-danger' : 'text-fg-muted',
                  )}
                >
                  {tr(`todo.dueGroups.${group}`)}
                </span>
                <span className="text-2xs text-fg-muted">{items.length}</span>
              </div>
              <div className="flex flex-col gap-1">
                {items.map((item) => renderTaskRow(item, density === 'compact'))}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const isCompact = viewMode === 'compact' || density === 'compact';
  return (
    <div className={cn('flex flex-col', isCompact ? 'gap-1' : 'gap-2')}>
      {todos.map((todo) => renderTaskRow(todo, isCompact))}
    </div>
  );
};
