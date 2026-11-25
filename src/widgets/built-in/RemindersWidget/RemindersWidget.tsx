import React, { useMemo, useState, type FormEvent } from 'react';
import { Bell, Calendar, CalendarCog, Check, Clock, Plus, Trash2 } from 'lucide-react';
import { parseIcalendar } from '@/core/calendar/ical';
import { commandBus } from '@/core/commands';
import { useNow } from '@/core/datetime/useNow';
import { useTranslation } from '@/core/i18n';
import { itemRepository, useItems, type Item } from '@/core/items';
import { runLogged } from '@/core/observability';
import { EmptyState, ErrorState, Skeleton } from '@/ui/feedback';
import { cn } from '@/ui/lib/cn';
import { Button } from '@/ui/primitives';
import { AgendaConnectionDialog } from '../AgendaWidget/AgendaConnectionDialog';
import { useCalendarConnection } from '../AgendaWidget/calendarConnection';
import type { RemindersWidgetSettings } from './manifest';
import type { WidgetProps } from '@/core/widget';

type ReminderFilterTab = 'upcoming' | 'overdue' | 'done';

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const RemindersWidget: React.FC<Partial<WidgetProps<RemindersWidgetSettings>>> = ({
  settings,
}) => {
  const { t, formatDate } = useTranslation();
  const now = useNow(30_000);
  const nowMs = now.getTime();
  const [tab, setTab] = useState<ReminderFilterTab>(settings?.defaultTab ?? 'upcoming');
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState(() => toLocalDateTimeInput(new Date(Date.now() + 3_600_000)));
  const [showCalendarDialog, setShowCalendarDialog] = useState(false);

  const { items, loading, error, reload } = useItems(itemRepository);
  const calendarConn = useCalendarConnection();

  const reminderItems = useMemo(
    () =>
      items
        .filter((item) => item.kind === 'reminder' || Boolean(item.remindAt))
        .sort((a, b) => Date.parse(a.remindAt ?? a.createdAt) - Date.parse(b.remindAt ?? b.createdAt)),
    [items],
  );

  const categorized = useMemo(() => {
    const overdue: Item[] = [];
    const upcoming: Item[] = [];
    const done: Item[] = [];
    for (const item of reminderItems) {
      if (item.status === 'done') {
        done.push(item);
      } else {
        const ts = Date.parse(item.remindAt ?? '');
        if (!Number.isNaN(ts) && ts <= nowMs) {
          overdue.push(item);
        } else {
          upcoming.push(item);
        }
      }
    }
    return { overdue, upcoming, done };
  }, [reminderItems, nowMs]);

  const upcomingCalendarEvents = useMemo(() => {
    if (calendarConn.state.status !== 'ready') return [];
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
    try {
      const parsed = parseIcalendar(calendarConn.state.text, {
        start: nowMs,
        end: nowMs + 7 * 86_400_000,
        zone,
      });
      return parsed.events.filter((e) => !e.allDay && e.start > nowMs).slice(0, 3);
    } catch {
      return [];
    }
  }, [calendarConn.state, nowMs]);

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    const parsed = Date.parse(when);
    const iso = Number.isNaN(parsed)
      ? new Date(Date.now() + 3_600_000).toISOString()
      : new Date(parsed).toISOString();

    runLogged(
      commandBus.dispatch('item.create', {
        kind: 'reminder',
        title: trimmed,
        status: 'todo',
        remindAt: iso,
      }),
      'storage',
      { widget: 'reminders' },
    );
    setTitle('');
  };

  const applyQuickOffset = (minutes: number) => {
    setWhen(toLocalDateTimeInput(new Date(Date.now() + minutes * 60_000)));
  };

  const completeReminder = (item: Item) => {
    runLogged(
      commandBus.dispatch('item.complete', { id: item.id, done: item.status !== 'done' }),
      'storage',
      { widget: 'reminders' },
    );
  };

  const snoozeReminder = (item: Item, minutes: number) => {
    const nextIso = new Date(Date.now() + minutes * 60_000).toISOString();
    runLogged(
      commandBus.dispatch('item.update', { id: item.id, patch: { remindAt: nextIso, status: 'todo' } }),
      'storage',
      { widget: 'reminders' },
    );
  };

  const deleteReminder = (id: string) => {
    runLogged(commandBus.dispatch('item.delete', { id }), 'storage', { widget: 'reminders' });
  };

  const remindBeforeCalendarEvent = (eventTitle: string, startMs: number) => {
    const remindMs = Math.max(Date.now() + 60_000, startMs - 15 * 60_000);
    runLogged(
      commandBus.dispatch('item.create', {
        kind: 'reminder',
        title: eventTitle,
        status: 'todo',
        remindAt: new Date(remindMs).toISOString(),
      }),
      'storage',
      { widget: 'reminders' },
    );
  };

  const visibleList = categorized[tab];

  return (
    <section
      aria-label={t('widgets.reminders')}
      className="flex h-full min-h-0 flex-col gap-2 p-2 select-none"
    >
      {/* Шапка: вкладки + подключение Google / Apple Calendar */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-line shrink-0">
        <div className="flex items-center gap-1 bg-surface/60 p-1 rounded-sm border border-line">
          {(['upcoming', 'overdue', 'done'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'px-2 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer flex items-center gap-1',
                tab === key
                  ? 'bg-primary text-primary-fg'
                  : 'text-fg-muted hover:text-fg hover:bg-surface-hover',
              )}
            >
              <span>{t(`reminders.tabs.${key}`)}</span>
              {categorized[key].length > 0 && (
                <span className="text-2xs opacity-80">{categorized[key].length}</span>
              )}
            </button>
          ))}
        </div>

        <Button
          size="icon"
          variant={calendarConn.connected ? 'secondary' : 'ghost'}
          aria-label={t('reminders.connectCalendar')}
          onClick={() => setShowCalendarDialog(true)}
          icon={<CalendarCog aria-hidden="true" className="w-4 h-4" />}
        />
      </div>

      {/* Форма быстрого создания напоминания */}
      <form onSubmit={handleAdd} className="flex flex-col gap-2 shrink-0">
        <div className="flex items-center gap-1">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('reminders.addPlaceholder')}
            aria-label={t('reminders.addPlaceholder')}
            className="flex-1 min-w-0 bg-surface text-xs text-fg border border-line rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          />
          <Button
            size="sm"
            variant="primary"
            type="submit"
            disabled={!title.trim()}
            aria-label={t('reminders.add')}
            icon={<Plus className="w-4 h-4" />}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <input
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
            aria-label={t('reminders.when')}
            className="bg-surface text-2xs text-fg border border-line rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          />
          <button
            type="button"
            onClick={() => applyQuickOffset(15)}
            className="px-2 py-1 text-2xs rounded-sm bg-surface border border-line text-fg-muted hover:text-fg cursor-pointer"
          >
            +15m
          </button>
          <button
            type="button"
            onClick={() => applyQuickOffset(60)}
            className="px-2 py-1 text-2xs rounded-sm bg-surface border border-line text-fg-muted hover:text-fg cursor-pointer"
          >
            +1h
          </button>
          <button
            type="button"
            onClick={() => applyQuickOffset(24 * 60)}
            className="px-2 py-1 text-2xs rounded-sm bg-surface border border-line text-fg-muted hover:text-fg cursor-pointer"
          >
            +24h
          </button>
        </div>
      </form>

      {/* Список напоминаний + ближайшие события календаря */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2">
        {error ? (
          <ErrorState message={t('reminders.loadError')} onRetry={reload} />
        ) : loading ? (
          <Skeleton className="w-full h-16 rounded-md" />
        ) : visibleList.length === 0 ? (
          <EmptyState
            title={t('reminders.emptyList')}
            description={t('reminders.emptyListHint')}
            icon={<Bell aria-hidden="true" className="w-6 h-6" />}
          />
        ) : (
          <ul className="flex flex-col gap-1">
            {visibleList.map((item) => {
              const ts = Date.parse(item.remindAt ?? '');
              const isOverdue = item.status !== 'done' && !Number.isNaN(ts) && ts <= nowMs;
              return (
                <li
                  key={item.id}
                  className={cn(
                    'flex items-center justify-between gap-2 p-2 rounded-sm border transition-colors',
                    isOverdue
                      ? 'bg-danger/10 border-danger/40'
                      : 'bg-surface/60 border-line hover:border-line-hover',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        'text-xs font-medium truncate',
                        item.status === 'done' ? 'text-fg-muted line-through' : 'text-fg',
                      )}
                    >
                      {item.title}
                    </p>
                    {!Number.isNaN(ts) && (
                      <p className="text-2xs text-fg-muted flex items-center gap-1">
                        <Clock aria-hidden="true" className="w-3 h-3 shrink-0" />
                        <time dateTime={item.remindAt}>
                          {formatDate(ts, { dateStyle: 'short', timeStyle: 'short' })}
                        </time>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.status !== 'done' && (
                      <button
                        type="button"
                        onClick={() => snoozeReminder(item, 15)}
                        title={t('reminders.snooze15')}
                        aria-label={t('reminders.snooze15')}
                        className="px-1 py-1 text-2xs rounded-xs text-fg-muted hover:text-primary hover:bg-surface-hover cursor-pointer"
                      >
                        +15m
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => completeReminder(item)}
                      aria-label={t('reminders.complete')}
                      className="p-1 rounded-xs text-fg-muted hover:text-success hover:bg-surface-hover cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteReminder(item.id)}
                      aria-label={t('common.delete')}
                      className="p-1 rounded-xs text-fg-muted hover:text-danger hover:bg-surface-hover cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Ближайшие события из Google / Apple Calendar */}
        {upcomingCalendarEvents.length > 0 && (
          <div className="flex flex-col gap-1 pt-2 border-t border-line">
            <span className="text-2xs font-semibold uppercase text-fg-muted flex items-center gap-1">
              <Calendar aria-hidden="true" className="w-3 h-3 text-primary" />
              {t('reminders.calendarEvents')}
            </span>
            {upcomingCalendarEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 p-2 rounded-sm bg-canvas/50 border border-line"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-fg truncate">
                    {ev.title || t('agenda.untitled')}
                  </p>
                  <p className="text-2xs text-fg-muted">
                    {formatDate(ev.start, { dateStyle: 'short', timeStyle: 'short' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => remindBeforeCalendarEvent(ev.title || t('agenda.untitled'), ev.start)}
                  className="px-2 py-1 text-2xs font-medium rounded-xs bg-surface border border-line text-fg-muted hover:text-primary hover:border-primary/50 cursor-pointer shrink-0"
                >
                  {t('reminders.remindBefore')}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCalendarDialog && (
        <AgendaConnectionDialog
          connected={calendarConn.connected}
          onClose={() => setShowCalendarDialog(false)}
        />
      )}
    </section>
  );
};
