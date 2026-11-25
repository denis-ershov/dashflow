import React, { useState, useEffect, useId, useMemo, useCallback } from 'react';
import { t, useI18nStore, useTranslation, type SupportedLanguage } from '@/core/i18n';
import {
  Plus,
  Trash2,
  CheckCheck,
  Flame,
  Calendar,
  CheckSquare,
  List,
  Columns3,
  CalendarClock,
  AlignJustify,
  Plug,
  RefreshCw,
} from 'lucide-react';
import type { WidgetProps } from '@/core/widget';
import { StorageAdapter } from '@/core/storage/StorageAdapter';
import { STORAGE_KEYS } from '@/core/storage/keys';
import { Button, Badge } from '@/ui/primitives';
import { EmptyState, ErrorState, Skeleton } from '@/ui/feedback';
import { cn } from '@/ui/lib/cn';
import type {
  TodoItem,
  TodoPriority,
  TodoFilter,
  TodoSettings,
  HabitItem,
  TodoTab,
  TodoViewMode,
  TodoSourceFilter,
} from './types';
import { runLogged } from '@/core/observability';
import { toLocalDateKey } from '@/core/datetime';
import { itemRepository, useItems, type ItemDraft, type Item } from '@/core/items';
import { commandBus } from '@/core/commands';
import { deleteManyWithUndo, dispatchWithUndoToast } from '@/features/commands/undo';
import { legacyLabels } from '@/features/settings/backupFile';
import { createSeeds, isFirstUseOf, useInstanceTarget } from '@/features/workspace/bindings';
import {
  loadCachedExternalTasks,
  loadTaskConnections,
  saveTaskConnections,
  syncAllTaskConnections,
  TASK_PROVIDER_LIST,
  updateExternalTaskStatus,
  type ExternalTask,
  type TaskProviderConnection,
  type UnifiedTaskStatus,
} from '@/core/tasks/providers';
import { TaskViews } from './TaskViews';
import { TaskIntegrationsPanel } from './TaskIntegrationsPanel';

/**
 * Записи хранятся как Item на доске экземпляра виджета, изменения идут через
 * команды (отмена, журнал). Привычки — в прежнем формате: у них своя модель «история по дням».
 */

/** Стартовые задачи — только в новом профиле, на языке интерфейса в момент создания */
const seedTasks = (lang: SupportedLanguage, boardId: string): ItemDraft[] => [
  { kind: 'task', title: t('todo.seed.install', undefined, lang), status: 'done', priority: 'high', boardId },
  { kind: 'task', title: t('todo.seed.setup', undefined, lang), status: 'todo', priority: 'medium', boardId },
];

/** Новая доска задач экземпляра; в новом профиле — со стартовыми задачами */
async function createTaskBoard(): Promise<string> {
  const lang = useI18nStore.getState().language;
  const labels = legacyLabels(lang);
  const firstUse = await isFirstUseOf('task');
  const board = await itemRepository.createBoard({
    title: labels.tasks,
    columns: [
      { id: 'todo', title: labels.todoColumn },
      { id: 'done', title: labels.doneColumn },
    ],
  });
  if (firstUse) await createSeeds(seedTasks(lang, board.id));
  return board.id;
}

const toTodo = (item: Item): TodoItem => {
  const status: UnifiedTaskStatus =
    item.status === 'done' ? 'done' : item.status === 'doing' ? 'doing' : 'todo';
  return {
    id: item.id,
    kind: item.kind,
    text: item.title,
    url: item.url,
    completed: status === 'done',
    status,
    priority: item.priority ?? 'medium',
    createdAt: Date.parse(item.createdAt),
    dueAt: item.dueAt,
    source: 'local',
  };
};

const externalToTodo = (task: ExternalTask): TodoItem => ({
  id: task.id,
  kind: 'task',
  text: task.title,
  url: task.url,
  completed: task.status === 'done',
  status: task.status,
  priority: task.priority,
  createdAt: task.updatedAt ? Date.parse(task.updatedAt) : undefined,
  dueAt: task.dueAt,
  source: task.provider,
  sourceLabel: task.sourceLabel,
  externalId: task.externalId,
  connectionId: task.connectionId,
  project: task.project,
});

const createDefaultHabits = (lang: SupportedLanguage): HabitItem[] => [
  { id: '1', title: t('todo.seed.water', undefined, lang), history: {} },
  { id: '2', title: t('todo.seed.reading', undefined, lang), history: {} },
  { id: '3', title: t('todo.seed.exercise', undefined, lang), history: {} },
];

const getDaysOfWeek = (lang: SupportedLanguage) => {
  const now = new Date();
  const currentDay = now.getDay();
  const distanceToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(now);
  monday.setDate(now.getDate() + distanceToMonday);

  const days: { dateStr: string; label: string; isToday: boolean }[] = [];
  const weekdayFormat = new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { weekday: 'short' });
  const todayStr = toLocalDateKey(now);

  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const dateStr = toLocalDateKey(d);
    days.push({
      dateStr,
      label: weekdayFormat.format(d),
      isToday: dateStr === todayStr,
    });
  }
  return days;
};

const calculateStreak = (history: Record<string, boolean>) => {
  let streak = 0;
  const d = new Date();
  while (true) {
    const dateStr = toLocalDateKey(d);
    if (history[dateStr]) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      if (streak === 0) {
        d.setDate(d.getDate() - 1);
        const yStr = toLocalDateKey(d);
        if (history[yStr]) {
          streak++;
          d.setDate(d.getDate() - 1);
          continue;
        }
      }
      break;
    }
  }
  return streak;
};

export const TodoWidget: React.FC<WidgetProps<TodoSettings>> = ({
  instanceId,
  settings,
  onUpdateSettings,
}) => {
  const [activeTab, setActiveTab] = useState<TodoTab>(settings?.defaultTab || 'todos');
  const [viewMode, setViewMode] = useState<TodoViewMode>(settings?.viewMode || 'list');
  const [sourceFilter, setSourceFilter] = useState<TodoSourceFilter>(
    settings?.sourceFilter || 'all',
  );
  const [connections, setConnections] = useState<TaskProviderConnection[]>([]);
  const [externalTasks, setExternalTasks] = useState<ExternalTask[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [showIntegrations, setShowIntegrations] = useState(false);
  const [habits, setHabits] = useState<HabitItem[]>([]);
  const [input, setInput] = useState('');
  const [priority, setPriority] = useState<TodoPriority>(settings?.defaultPriority || 'medium');
  const [activeFilter, setActiveFilter] = useState<TodoFilter>(settings?.filter || 'all');
  const showProgress = settings?.showProgress !== false;
  const prioritySelectId = useId();

  const { t: tr, tp, language } = useTranslation();
  const weekDays = getDaysOfWeek(language);

  useEffect(() => {
    if (settings?.defaultTab) {
      setActiveTab(settings.defaultTab);
    }
  }, [settings?.defaultTab]);

  useEffect(() => {
    if (settings?.viewMode) {
      setViewMode(settings.viewMode);
    }
  }, [settings?.viewMode]);

  useEffect(() => {
    if (settings?.sourceFilter) {
      setSourceFilter(settings.sourceFilter);
    }
  }, [settings?.sourceFilter]);

  useEffect(() => {
    let cancelled = false;
    const loadProviders = async () => {
      const [conns, cached] = await Promise.all([
        loadTaskConnections(),
        loadCachedExternalTasks(),
      ]);
      if (!cancelled) {
        setConnections(conns);
        setExternalTasks(cached);
      }
    };
    runLogged(loadProviders(), 'storage', { widget: 'todo' });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (settings?.defaultPriority) {
      setPriority(settings.defaultPriority);
    }
  }, [settings?.defaultPriority]);

  useEffect(() => {
    if (settings?.filter) {
      setActiveFilter(settings.filter);
    }
  }, [settings?.filter]);

  const habitKey = instanceId ? `${STORAGE_KEYS.HABIT_ITEMS}_${instanceId}` : STORAGE_KEYS.HABIT_ITEMS;

  // Задачи: доска экземпляра → записи доски (обновляются из любой вкладки)
  const board = useInstanceTarget(instanceId, 'boardId', createTaskBoard);
  const taskQuery = useMemo(() => ({ boardId: board.id ?? '' }), [board.id]);
  const tasks = useItems(itemRepository, taskQuery, { enabled: board.id !== null });
  const localTodos = useMemo(
    () => tasks.items.filter((item) => item.status !== 'inbox').map(toTodo),
    [tasks.items],
  );
  const externalTodos = useMemo(() => externalTasks.map(externalToTodo), [externalTasks]);
  const todos = useMemo(() => [...localTodos, ...externalTodos], [localTodos, externalTodos]);

  const handleSyncExternal = useCallback(
    async (list: TaskProviderConnection[] = connections) => {
      if (list.every((c) => !c.enabled)) {
        setExternalTasks([]);
        return;
      }
      setSyncing(true);
      try {
        const res = await syncAllTaskConnections(list);
        setExternalTasks(res.tasks);
        setConnections(res.connections);
      } finally {
        setSyncing(false);
      }
    },
    [connections],
  );

  const handleSaveConnections = useCallback(
    (next: TaskProviderConnection[]) => {
      setConnections(next);
      runLogged(
        saveTaskConnections(next).then(() => handleSyncExternal(next)),
        'storage',
        { widget: 'todo' },
      );
    },
    [handleSyncExternal],
  );

  useEffect(() => {
    let cancelled = false;
    const language = useI18nStore.getState().language;

    // Копия экземпляра важнее общего ключа: общий — запасной вариант для нового виджета
    const loadHabits = async () => {
      const baseHabits = await StorageAdapter.get<HabitItem[]>(
        STORAGE_KEYS.HABIT_ITEMS,
        createDefaultHabits(language),
      );
      const scopedHabits =
        habitKey !== STORAGE_KEYS.HABIT_ITEMS ? await StorageAdapter.get<HabitItem[]>(habitKey, []) : [];
      if (!cancelled) setHabits(scopedHabits.length > 0 ? scopedHabits : baseHabits);
    };
    runLogged(loadHabits(), 'storage', { widget: 'todo' });

    return () => {
      cancelled = true;
    };
  }, [habitKey]);

  const saveHabits = (newHabits: HabitItem[]) => {
    setHabits(newHabits);
    const persist = async () => {
      await StorageAdapter.set(STORAGE_KEYS.HABIT_ITEMS, newHabits);
      if (habitKey !== STORAGE_KEYS.HABIT_ITEMS) await StorageAdapter.set(habitKey, newHabits);
    };
    runLogged(persist(), 'storage', { widget: 'todo' });
  };

  const run = useCallback((task: Promise<unknown>) => {
    runLogged(task, 'storage', { widget: 'todo' });
  }, []);

  const addTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    if (activeTab === 'todos') {
      if (!board.id) return;
      run(
        commandBus.dispatch('item.create', {
          kind: 'task',
          title: trimmed,
          priority,
          status: 'todo',
          boardId: board.id,
        }),
      );
    } else {
      const newHabit: HabitItem = {
        id: Date.now().toString(),
        title: trimmed,
        history: {},
        createdAt: Date.now(),
      };
      saveHabits([...habits, newHabit]);
    }
    setInput('');
  };

  const handleChangeStatus = useCallback(
    (todo: TodoItem, nextStatus: UnifiedTaskStatus) => {
      if (todo.source && todo.source !== 'local') {
        setExternalTasks((prev) =>
          prev.map((t) => (t.id === todo.id ? { ...t, status: nextStatus } : t)),
        );
        const match = externalTasks.find((t) => t.id === todo.id);
        if (match) {
          run(updateExternalTaskStatus(connections, match, nextStatus));
        }
        return;
      }
      if (nextStatus === 'done' || todo.status === 'done') {
        run(commandBus.dispatch('item.complete', { id: todo.id, done: nextStatus === 'done' }));
        if (nextStatus === 'doing') {
          run(commandBus.dispatch('item.update', { id: todo.id, patch: { status: 'doing' } }));
        }
      } else {
        run(commandBus.dispatch('item.update', { id: todo.id, patch: { status: nextStatus } }));
      }
    },
    [connections, externalTasks, run],
  );

  const toggleTodo = (todo: TodoItem) => {
    handleChangeStatus(todo, todo.completed ? 'todo' : 'done');
  };

  const toggleHabitDay = (habitId: string, dateStr: string) => {
    const updated = habits.map((h) => {
      if (h.id !== habitId) return h;
      const isDone = !!h.history[dateStr];
      const newHistory = { ...h.history };
      if (isDone) {
        delete newHistory[dateStr];
      } else {
        newHistory[dateStr] = true;
      }
      return { ...h, history: newHistory };
    });
    saveHabits(updated);
  };

  const deleteTodo = (id: string) => {
    run(dispatchWithUndoToast('item.delete', { id }));
  };

  const deleteHabit = (id: string) => {
    saveHabits(habits.filter((h) => h.id !== id));
  };

  const clearCompleted = () => {
    run(deleteManyWithUndo(localTodos.filter((todo) => todo.completed).map((todo) => todo.id)));
  };

  const completedCount = todos.filter((t) => t.completed).length;

  const sortBy = settings?.sortBy || 'date';
  const hideCompleted = Boolean(settings?.hideCompleted);
  const density = settings?.density || 'comfortable';

  let filteredTodos = todos.filter((todo) => {
    if (sourceFilter === 'local' && todo.source && todo.source !== 'local') return false;
    if (sourceFilter !== 'all' && sourceFilter !== 'local' && todo.source !== sourceFilter) {
      return false;
    }
    if (hideCompleted && todo.completed) return false;
    if (activeFilter === 'active') return !todo.completed;
    if (activeFilter === 'completed') return todo.completed;
    return true;
  });

  filteredTodos = [...filteredTodos].sort((a, b) => {
    if (sortBy === 'priority') {
      const pMap = { high: 3, medium: 2, low: 1 };
      return (pMap[b.priority] || 0) - (pMap[a.priority] || 0);
    }
    if (sortBy === 'text') {
      return a.text.localeCompare(b.text);
    }
    return (b.createdAt || 0) - (a.createdAt || 0);
  });

  return (
    <div className="flex flex-col h-full gap-3 p-3 select-none">
      {/* Главные вкладки: Задачи / Привычки */}
      <div className="flex items-center justify-between pb-2 border-b border-line">
        <div className="flex items-center gap-1 bg-surface/50 p-1 rounded-xl border border-line">
          <button
            type="button"
            onClick={() => {
              setActiveTab('todos');
              onUpdateSettings?.({ defaultTab: 'todos' });
            }}
            className={cn(
              'flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
              activeTab === 'todos'
                ? 'bg-primary text-primary-fg shadow-1'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            <CheckSquare className="w-4 h-4" />
            <span>{tr('todo.tabs.todos')}</span>
            <Badge variant="glass" className="ml-1 text-2xs">
              {todos.length}
            </Badge>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('habits');
              onUpdateSettings?.({ defaultTab: 'habits' });
            }}
            className={cn(
              'flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer',
              activeTab === 'habits'
                ? 'bg-primary text-primary-fg shadow-1'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            <Calendar className="w-4 h-4" />
            <span>{tr('todo.tabs.habits')}</span>
            <Badge variant="glass" className="ml-1 text-2xs">
              {habits.length}
            </Badge>
          </button>
        </div>

        {activeTab === 'todos' && (
          <div className="flex items-center gap-1">
            <Badge variant="glass">
              {completedCount}/{todos.length}
            </Badge>
            {connections.some((c) => c.enabled) && (
              <button
                type="button"
                onClick={() => void handleSyncExternal()}
                disabled={syncing}
                title={tr('todo.syncNow')}
                aria-label={tr('todo.syncNow')}
                className="text-fg-muted hover:text-primary transition-colors cursor-pointer p-1 disabled:opacity-50"
              >
                <RefreshCw className={cn('w-4 h-4', syncing && 'animate-spin text-primary')} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowIntegrations((prev) => !prev)}
              title={tr('todo.integrations')}
              aria-label={tr('todo.integrations')}
              aria-pressed={showIntegrations}
              className={cn(
                'transition-colors cursor-pointer p-1 rounded-sm',
                showIntegrations || connections.some((c) => c.enabled)
                  ? 'text-primary bg-surface-hover'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <Plug className="w-4 h-4" />
            </button>
            {completedCount > 0 && (
              <button
                type="button"
                onClick={clearCompleted}
                title={tr('todo.clearCompleted')}
                aria-label={tr('todo.clearCompletedLabel')}
                className="text-xs text-fg-dim hover:text-danger transition-colors cursor-pointer p-1"
              >
                <CheckCheck className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Панель переключения видов (Список / Канбан / По срокам / Компакт) и источника */}
      {activeTab === 'todos' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label={tr('widgetFields.todo.viewMode.label')}
            className="flex items-center gap-1 bg-surface/50 p-1 rounded-sm border border-line"
          >
            {(
              [
                { id: 'list', icon: List },
                { id: 'kanban', icon: Columns3 },
                { id: 'timeline', icon: CalendarClock },
                { id: 'compact', icon: AlignJustify },
              ] as const
            ).map(({ id, icon: Icon }) => (
              <button
                key={id}
                type="button"
                title={tr(`todo.views.${id}`)}
                aria-label={tr(`todo.views.${id}`)}
                aria-pressed={viewMode === id}
                onClick={() => {
                  setViewMode(id);
                  onUpdateSettings?.({ viewMode: id });
                }}
                className={cn(
                  'p-1 rounded-xs text-xs transition-colors cursor-pointer',
                  viewMode === id
                    ? 'bg-primary text-primary-fg'
                    : 'text-fg-muted hover:text-fg hover:bg-surface-hover',
                )}
              >
                <Icon className="w-3 h-3" />
              </button>
            ))}
          </div>

          {connections.some((c) => c.enabled) && (
            <select
              aria-label={tr('todo.sources.all')}
              value={sourceFilter}
              onChange={(e) => {
                const next = e.target.value as TodoSourceFilter;
                setSourceFilter(next);
                onUpdateSettings?.({ sourceFilter: next });
              }}
              className="bg-surface text-xs text-fg border border-line rounded-sm px-2 py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <option value="all">{tr('todo.sources.all')}</option>
              <option value="local">{tr('todo.sources.local')}</option>
              {TASK_PROVIDER_LIST.filter((p) =>
                connections.some((c) => c.enabled && c.provider === p.id),
              ).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Панель подключения внешних трекеров */}
      {activeTab === 'todos' && showIntegrations && (
        <TaskIntegrationsPanel
          connections={connections}
          syncing={syncing}
          onSaveConnections={handleSaveConnections}
          onSyncNow={() => void handleSyncExternal()}
          onClose={() => setShowIntegrations(false)}
        />
      )}

      {/* Индикатор прогресса выполнения задач */}
      {showProgress && activeTab === 'todos' && todos.length > 0 && (
        <div className="w-full bg-canvas h-1 rounded-xs overflow-hidden border border-line">
          <div
            className="bg-primary h-full transition-all duration-normal rounded-xs"
            style={{ width: `${Math.round((completedCount / todos.length) * 100)}%` }}
          />
        </div>
      )}

      {/* Форма добавления */}
      <form onSubmit={addTodo} className="flex items-center gap-2">
        <input
          type="text"
          aria-label={activeTab === 'todos' ? tr('todo.newTask') : tr('todo.newHabit')}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          // Пока доска экземпляра создаётся или переносится, задачу некуда добавить
          disabled={activeTab === 'todos' && board.id === null}
          placeholder={
            activeTab === 'todos' ? tr('todo.newTaskPlaceholder') : tr('todo.newHabitPlaceholder')
          }
          className="flex-1 bg-surface text-xs placeholder:text-fg-muted border border-line rounded-xl px-3 py-2 min-h-9.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        />

        {activeTab === 'todos' && (
          <>
            <label htmlFor={prioritySelectId} className="sr-only">{tr('todo.priority')}</label>
            <select
              id={prioritySelectId}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TodoPriority)}
              className="bg-surface text-xs border border-line rounded-xl px-2 py-2 min-h-9.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer"
            >
              <option value="low">{tr('todo.priorities.low')}</option>
              <option value="medium">{tr('todo.priorities.medium')}</option>
              <option value="high">{tr('todo.priorities.high')}</option>
            </select>
          </>
        )}

        <Button
          size="sm"
          variant="primary"
          type="submit"
          aria-label={tr('todo.add')}
          disabled={!input.trim() || (activeTab === 'todos' && board.id === null)}
          icon={<Plus className="w-4 h-4" />}
          className="min-h-9.5 min-w-9.5"
        />
      </form>

      {/* Контент: Список задач */}
      {activeTab === 'todos' ? (
        <>
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2">
            {board.error || tasks.error ? (
              <ErrorState
                title={tr('todo.loadErrorTitle')}
                message={tr('todo.loadError')}
                onRetry={tasks.reload}
              />
            ) : board.id === null || tasks.loading ? (
              <div className="space-y-2" aria-busy="true">
                <Skeleton className="w-full h-10 rounded-xl" />
                <Skeleton className="w-full h-10 rounded-xl" />
              </div>
            ) : filteredTodos.length === 0 ? (
              <EmptyState
                title={tr('todo.allDone')}
                description={tr('todo.allDoneHint')}
              />
            ) : (
              <TaskViews
                todos={filteredTodos}
                viewMode={viewMode}
                density={density}
                onToggle={toggleTodo}
                onChangeStatus={handleChangeStatus}
                onDelete={(todo) => deleteTodo(todo.id)}
              />
            )}
          </div>

          {/* Фильтры внизу */}
          <div className="flex items-center justify-center gap-1 pt-2 border-t border-line text-xs">
            {(['all', 'active', 'completed'] as TodoFilter[]).map((filterKey) => (
              <button
                key={filterKey}
                type="button"
                onClick={() => {
                  setActiveFilter(filterKey);
                  onUpdateSettings?.({ filter: filterKey });
                }}
                className={cn(
                  'px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer',
                  activeFilter === filterKey
                    ? 'bg-surface text-primary font-semibold'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                {tr(`todo.filters.${filterKey}`)}
              </button>
            ))}
          </div>
        </>
      ) : (
        /* Контент: Трекер привычек */
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-2">
          {habits.length === 0 ? (
            <EmptyState
              title={tr('todo.noHabits')}
              description={tr('todo.noHabitsHint')}
            />
          ) : (
            habits.map((habit) => {
              const streak = calculateStreak(habit.history);
              return (
                <div
                  key={habit.id}
                  className="group flex flex-col p-2 rounded-xl bg-surface/60 hover:bg-surface border border-line transition-all gap-2"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-semibold text-fg truncate">
                        {habit.title}
                      </span>
                      {streak > 0 && (
                        <span className="flex items-center gap-1 text-2xs font-bold text-warning bg-warning/10 px-2 py-0.5 rounded-md">
                          <Flame className="w-3 h-3 text-warning shrink-0" />
                          {tp('todo.streak', streak)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      aria-label={tr('todo.deleteHabit', { title: habit.title })}
                      onClick={() => deleteHabit(habit.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-fg-dim hover:text-danger rounded transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Матрица 7 дней недели */}
                  <div className="grid grid-cols-7 gap-1">
                    {weekDays.map((day) => {
                      const isDone = !!habit.history[day.dateStr];
                      return (
                        <button
                          key={day.dateStr}
                          type="button"
                          onClick={() => toggleHabitDay(habit.id, day.dateStr)}
                          title={`${day.label} (${day.dateStr})`}
                          aria-label={tr('todo.markDay', { day: day.label, title: habit.title })}
                          className={cn(
                            'flex flex-col items-center justify-center py-1 rounded-lg text-2xs font-semibold transition-all cursor-pointer border',
                            isDone
                              ? 'bg-primary text-primary-fg border-primary shadow-1'
                              : day.isToday
                                ? 'bg-surface text-fg border-primary/50'
                                : 'bg-surface text-fg-muted border-line hover:border-line-hover',
                          )}
                        >
                          <span>{day.label}</span>
                          <span className="text-2xs mt-0.5 font-normal opacity-80">
                            {isDone ? '✓' : '•'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
