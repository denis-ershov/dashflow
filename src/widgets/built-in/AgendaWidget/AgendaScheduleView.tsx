import { Calendar, CheckSquare } from 'lucide-react';
import { useTranslation } from '@/core/i18n';
import { cn } from '@/ui/lib/cn';
import { onAgendaDay, type AgendaDay, type AgendaEntry } from './agendaDays';

interface DayTimelineProps {
  day: AgendaDay;
  entries: AgendaEntry[];
  nowMs: number;
}

/** Почасовой таймлайн одного дня с маркером текущего времени и секцией «Весь день» */
export function AgendaDayTimeline({ day, entries, nowMs }: DayTimelineProps) {
  const { t, formatDate } = useTranslation();
  const dayEntries = entries.filter((entry) => onAgendaDay(entry, day));
  const allDayEntries = dayEntries.filter((entry) => entry.allDay || entry.start < day.start);
  const timedEntries = dayEntries.filter((entry) => !entry.allDay && entry.start >= day.start);

  const nowDate = new Date(nowMs);
  const isToday = nowMs >= day.start && nowMs < day.end;
  const currentHour = nowDate.getHours();

  let minHour = 8;
  let maxHour = 21;
  for (const entry of timedEntries) {
    const h = new Date(entry.start).getHours();
    if (h < minHour) minHour = h;
    if (h > maxHour) maxHour = h;
  }
  if (isToday) {
    if (currentHour < minHour) minHour = currentHour;
    if (currentHour > maxHour) maxHour = currentHour;
  }

  const hours = Array.from({ length: maxHour - minHour + 1 }, (_, i) => minHour + i);

  return (
    <div className="flex flex-col gap-2">
      {allDayEntries.length > 0 && (
        <div className="flex flex-col gap-1 p-2 rounded-sm bg-surface/60 border border-line">
          <span className="text-2xs font-semibold uppercase text-fg-muted">
            {t('agenda.allDay')}
          </span>
          <div className="flex flex-wrap gap-1">
            {allDayEntries.map((entry) => (
              <span
                key={entry.id}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-xs bg-primary/15 border border-primary/40 text-xs font-medium text-fg"
              >
                {entry.title || t('agenda.untitled')}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col divide-y divide-line/40 border border-line rounded-md overflow-hidden">
        {hours.map((hour) => {
          const slotEntries = timedEntries.filter(
            (entry) => new Date(entry.start).getHours() === hour,
          );
          const isCurrentHour = isToday && hour === currentHour;
          const label = `${String(hour).padStart(2, '0')}:00`;

          return (
            <div
              key={hour}
              className={cn(
                'flex items-stretch gap-2 px-2 py-1 min-h-9 transition-colors',
                isCurrentHour ? 'bg-primary/10' : 'bg-surface/30',
              )}
            >
              <span
                className={cn(
                  'w-11 shrink-0 text-2xs font-mono pt-1',
                  isCurrentHour ? 'text-primary font-semibold' : 'text-fg-muted',
                )}
              >
                {label}
              </span>

              <div className="flex-1 min-w-0 flex flex-col gap-1">
                {isCurrentHour && (
                  <div className="flex items-center gap-1" aria-label={t('agenda.now')}>
                    <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                    <span className="h-px flex-1 bg-primary/70" />
                  </div>
                )}

                {slotEntries.map((entry) => {
                  const Icon = entry.task ? CheckSquare : Calendar;
                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        'flex items-center gap-2 px-2 py-1 rounded-xs border text-xs',
                        entry.task
                          ? 'bg-warning/10 border-warning/40 text-fg'
                          : 'bg-surface border-line text-fg',
                      )}
                    >
                      <Icon aria-hidden="true" className="w-3 h-3 text-primary shrink-0" />
                      <span className="truncate font-medium">
                        {entry.title || t('agenda.untitled')}
                      </span>
                      <time
                        className="ms-auto text-2xs text-fg-muted shrink-0"
                        dateTime={new Date(entry.start).toISOString()}
                      >
                        {formatDate(entry.start, { timeStyle: 'short' })}
                      </time>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface WeekGridProps {
  days: AgendaDay[];
  entries: AgendaEntry[];
  todayStart: number;
}

/** Адаптивная 7-дневная сетка недели (мобильные — вертикально, десктоп — 7 колонок) */
export function AgendaWeekGrid({ days, entries, todayStart }: WeekGridProps) {
  const { t, formatDate } = useTranslation();

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2">
      {days.map((day) => {
        const dayEntries = entries.filter((entry) => onAgendaDay(entry, day));
        const isToday = day.start === todayStart;

        return (
          <div
            key={day.start}
            className={cn(
              'flex flex-col gap-1 p-2 rounded-md border min-w-0',
              isToday ? 'bg-primary/10 border-primary/60' : 'bg-surface/40 border-line',
            )}
          >
            <div className="flex items-center justify-between gap-1 pb-1 border-b border-line/60">
              <span
                className={cn(
                  'text-2xs font-semibold uppercase truncate',
                  isToday ? 'text-primary' : 'text-fg-muted',
                )}
              >
                {formatDate(day.start, { weekday: 'short', day: 'numeric' })}
              </span>
              {dayEntries.length > 0 && (
                <span className="text-2xs text-fg-muted px-1 rounded-xs bg-surface border border-line">
                  {dayEntries.length}
                </span>
              )}
            </div>

            {dayEntries.length === 0 ? (
              <p className="text-2xs text-fg-dim py-1">{t('agenda.freeDay')}</p>
            ) : (
              <div className="flex flex-col gap-1">
                {dayEntries.slice(0, 8).map((entry) => (
                  <div
                    key={entry.id}
                    className={cn(
                      'flex flex-col p-1 rounded-xs border text-2xs',
                      entry.task
                        ? 'bg-warning/10 border-warning/40 text-fg'
                        : 'bg-surface border-line text-fg',
                    )}
                  >
                    <span className="font-medium truncate">
                      {entry.title || t('agenda.untitled')}
                    </span>
                    <span className="text-fg-muted">
                      {entry.allDay
                        ? t('agenda.allDay')
                        : formatDate(entry.start, { timeStyle: 'short' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
