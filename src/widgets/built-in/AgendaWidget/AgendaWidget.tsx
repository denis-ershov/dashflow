import { useMemo, useState, type FormEvent } from 'react';
import { Calendar, CalendarCog, LayoutGrid, List, Plus, RefreshCw } from 'lucide-react';
import { parseIcalendar, type CalendarEvent } from '@/core/calendar/ical';
import { commandBus } from '@/core/commands';
import { useNow } from '@/core/datetime/useNow';
import { useTranslation } from '@/core/i18n';
import { itemRepository, useItems } from '@/core/items';
import { runLogged } from '@/core/observability';
import { EmptyState, ErrorState, Spinner } from '@/ui/feedback';
import { Button } from '@/ui/primitives';
import { AgendaConnectionDialog } from './AgendaConnectionDialog';
import { AgendaDayList } from './AgendaDayList';
import { AgendaDayTimeline, AgendaWeekGrid } from './AgendaScheduleView';
import { getAgendaDays, listAgendaEntries } from './agendaDays';
import { useCalendarConnection } from './calendarConnection';
import { useHubCalendar } from './useHubCalendar';

const NO_EVENTS: CalendarEvent[] = [];

function AgendaCalendarStatus({
  connection,
}: {
  connection: ReturnType<typeof useCalendarConnection>;
}) {
  const { t } = useTranslation();
  const { state, request, refresh } = connection;
  if (state.status === 'loading') return <Spinner />;
  if (state.status === 'permission') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-fg-muted" role="status">
          {t('agenda.permission')}
        </p>
        <Button size="sm" variant="secondary" onClick={() => void request().catch(refresh)}>
          {t('agenda.allow')}
        </Button>
      </div>
    );
  }
  if (state.status === 'network' || state.status === 'timeout' || state.status === 'tooLarge') {
    return <ErrorState message={t(`agenda.${state.status}`)} onRetry={refresh} />;
  }
  return null;
}

export function AgendaWidget() {
  const { t } = useTranslation();
  const now = useNow(60_000);
  const [week, setWeek] = useState(false);
  const [scheduleView, setScheduleView] = useState<'list' | 'grid'>('list');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickTime, setQuickTime] = useState(() => {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(Math.min(23, d.getHours() + 1))}:00`;
  });
  const [showCalendar, setShowCalendar] = useState(false);

  const handleQuickAdd = (event: FormEvent) => {
    event.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    const parsed = Date.parse(quickTime);
    const iso = Number.isNaN(parsed) ? new Date().toISOString() : new Date(parsed).toISOString();
    runLogged(
      commandBus.dispatch('item.create', {
        kind: 'task',
        title,
        status: 'todo',
        dueAt: iso,
        remindAt: iso,
      }),
      'storage',
      { widget: 'agenda' },
    );
    setQuickTitle('');
    setShowQuickAdd(false);
  };
  const { items, loading, error, reload } = useItems(itemRepository);
  const connection = useCalendarConnection();
  const hubCalendar = useHubCalendar(!connection.connected);
  const text = connection.state.status === 'ready' ? connection.state.text : undefined;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  const days = getAgendaDays(today, week);
  const start = days[0]?.start ?? today;
  const end = days.at(-1)?.end ?? today;

  const calendar = useMemo(() => {
    if (text === undefined) return hubCalendar ?? undefined;
    try {
      return parseIcalendar(text, { start, end, zone });
    } catch {
      return null;
    }
  }, [text, start, end, zone, hubCalendar]);
  const entries = useMemo(
    () => listAgendaEntries(items, calendar?.events ?? NO_EVENTS, start, end),
    [items, calendar, start, end],
  );
  const showEmpty =
    !loading &&
    !error &&
    calendar !== null &&
    entries.length === 0 &&
    (connection.state.status === 'empty' || connection.state.status === 'ready');

  return (
    <section
      className="flex h-full min-h-0 min-w-0 flex-col gap-2 p-2 sm:p-3"
      aria-label={t('widgets.agenda')}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <div
          className="flex flex-wrap items-center gap-1"
          role="group"
          aria-label={t('agenda.period')}
        >
          <Button
            size="sm"
            variant={week ? 'ghost' : 'secondary'}
            aria-pressed={!week}
            onClick={() => setWeek(false)}
          >
            {t('agenda.today')}
          </Button>
          <Button
            size="sm"
            variant={week ? 'secondary' : 'ghost'}
            aria-pressed={week}
            onClick={() => setWeek(true)}
          >
            {t('agenda.week')}
          </Button>
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-1">
          <Button
            size="icon"
            variant={scheduleView === 'grid' ? 'secondary' : 'ghost'}
            aria-label={scheduleView === 'grid' ? t('agenda.viewList') : t('agenda.viewGrid')}
            aria-pressed={scheduleView === 'grid'}
            onClick={() => setScheduleView((v) => (v === 'list' ? 'grid' : 'list'))}
            icon={
              scheduleView === 'grid' ? (
                <List aria-hidden="true" size={16} />
              ) : (
                <LayoutGrid aria-hidden="true" size={16} />
              )
            }
          />
          <Button
            size="icon"
            variant={showQuickAdd ? 'secondary' : 'ghost'}
            aria-label={t('agenda.quickAdd')}
            aria-pressed={showQuickAdd}
            onClick={() => setShowQuickAdd((prev) => !prev)}
            icon={<Plus aria-hidden="true" size={16} />}
          />
          {connection.connected && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('agenda.refresh')}
              onClick={connection.refresh}
              disabled={connection.state.status === 'loading'}
              icon={<RefreshCw aria-hidden="true" size={18} />}
            />
          )}
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('agenda.calendar')}
            onClick={() => setShowCalendar(true)}
            aria-haspopup="dialog"
            icon={<CalendarCog aria-hidden="true" size={18} />}
          />
        </div>
      </div>
      {showQuickAdd && (
        <form
          onSubmit={handleQuickAdd}
          className="flex flex-wrap items-center gap-2 p-2 rounded-sm bg-surface border border-line shrink-0"
        >
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder={t('agenda.quickAddPlaceholder')}
            className="flex-1 min-w-32 bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            autoFocus
          />
          <input
            type="datetime-local"
            value={quickTime}
            onChange={(e) => setQuickTime(e.target.value)}
            className="bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          />
          <Button size="sm" variant="primary" type="submit" disabled={!quickTitle.trim()}>
            {t('agenda.quickAddSave')}
          </Button>
        </form>
      )}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pe-1">
        <AgendaCalendarStatus connection={connection} />
        {hubCalendar && (
          <p className="text-xs text-fg-muted">{t('integrations.calendarSource')}</p>
        )}
        {loading && <Spinner />}
        {error && <ErrorState message={t('agenda.tasksError')} onRetry={reload} />}
        {calendar === null && (
          <ErrorState message={t('agenda.invalidCalendar')} onRetry={connection.refresh} />
        )}
        {(calendar?.unsupported ?? 0) > 0 && (
          <p className="text-xs text-fg-muted" role="status">
            {t('agenda.unsupported')}
          </p>
        )}
        {calendar?.truncated && (
          <p className="text-xs text-fg-muted" role="status">
            {t('agenda.truncated')}
          </p>
        )}
        {scheduleView === 'grid' ? (
          week ? (
            <AgendaWeekGrid days={days} entries={entries} todayStart={today} />
          ) : (
            days[0] && (
              <AgendaDayTimeline day={days[0]} entries={entries} nowMs={now.getTime()} />
            )
          )
        ) : (
          <>
            {showEmpty && (
              <EmptyState
                title={t('agenda.empty')}
                description={t('agenda.emptyHint')}
                icon={<Calendar aria-hidden="true" size={24} />}
              />
            )}
            {days.map((day) => (
              <AgendaDayList key={day.start} day={day} entries={entries} />
            ))}
          </>
        )}
      </div>
      {showCalendar && (
        <AgendaConnectionDialog
          connected={connection.connected}
          onClose={() => setShowCalendar(false)}
        />
      )}
    </section>
  );
}
