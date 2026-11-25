import React, { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  Info,
  Plug,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useTranslation } from '@/core/i18n';
import { isSafeHttpUrl } from '@/core/network';
import {
  createNotificationTransport,
  isValidTransportEndpoint,
  loadNotifications,
  loadNotificationTransport,
  saveNotifications,
  saveNotificationTransport,
  type NotificationItem,
  type NotificationSeverity,
  type NotificationTransportConfig,
  type NotificationTransportMode,
} from '@/core/notifications';
import { runLogged } from '@/core/observability';
import { EmptyState } from '@/ui/feedback';
import { cn } from '@/ui/lib/cn';
import { Badge, Button } from '@/ui/primitives';
import type { WidgetProps } from '@/core/widget';
import type { NotificationsWidgetSettings } from './manifest';

type NotificationFilter = 'all' | 'unread' | 'nexus';

const SEVERITY_ICON: Record<NotificationSeverity, React.ComponentType<{ className?: string }>> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
};

const SEVERITY_COLOR: Record<NotificationSeverity, string> = {
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  error: 'text-danger',
};

export const NotificationsWidget: React.FC<Partial<WidgetProps<NotificationsWidgetSettings>>> = ({
  settings,
}) => {
  const { t, formatDate } = useTranslation();
  const [filter, setFilter] = useState<NotificationFilter>(settings?.defaultFilter ?? 'all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [transport, setTransport] = useState<NotificationTransportConfig>({ mode: 'none' });
  const [showTransport, setShowTransport] = useState(false);
  const [draftTransport, setDraftTransport] = useState<NotificationTransportConfig>({
    mode: 'none',
  });
  const [transportError, setTransportError] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [storedItems, storedTransport] = await Promise.all([
        loadNotifications(),
        loadNotificationTransport(),
      ]);
      if (active) {
        setItems(storedItems);
        setTransport(storedTransport);
        setDraftTransport(storedTransport);
      }
    };
    runLogged(load(), 'storage', { widget: 'notifications' });
    return () => {
      active = false;
    };
  }, []);

  const transportHandle = useMemo(
    () =>
      createNotificationTransport(transport, (incoming) => {
        setItems((prev) => {
          const next = [incoming, ...prev];
          runLogged(saveNotifications(next), 'storage', { widget: 'notifications' });
          return next;
        });
      }),
    [transport],
  );

  useEffect(() => () => transportHandle.disconnect(), [transportHandle]);

  const persistItems = (next: NotificationItem[]) => {
    setItems(next);
    runLogged(saveNotifications(next), 'storage', { widget: 'notifications' });
  };

  const unreadCount = useMemo(() => items.filter((i) => !i.read).length, [items]);

  const visibleItems = useMemo(() => {
    if (filter === 'unread') return items.filter((i) => !i.read);
    if (filter === 'nexus') return items.filter((i) => i.source === 'nexus');
    return items;
  }, [items, filter]);

  const markAllRead = () => {
    persistItems(items.map((item) => ({ ...item, read: true })));
  };

  const toggleRead = (id: string) => {
    persistItems(items.map((item) => (item.id === id ? { ...item, read: !item.read } : item)));
  };

  const removeItem = (id: string) => {
    persistItems(items.filter((item) => item.id !== id));
  };

  const addDemoNotification = () => {
    const demo: NotificationItem = {
      id: `notif-${Date.now()}`,
      title: t('notifications.demoTitle'),
      body: t('notifications.demoBody'),
      severity: 'info',
      source: 'nexus',
      createdAt: new Date().toISOString(),
      read: false,
    };
    persistItems([demo, ...items]);
  };

  const handleSaveTransport = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidTransportEndpoint(draftTransport.mode, draftTransport.endpointUrl)) {
      setTransportError(true);
      return;
    }
    setTransportError(false);
    setTransport(draftTransport);
    runLogged(saveNotificationTransport(draftTransport), 'storage', { widget: 'notifications' });
    setShowTransport(false);
  };

  return (
    <section
      aria-label={t('widgets.notifications')}
      className="flex h-full min-h-0 flex-col gap-2 p-2 select-none"
    >
      {/* Шапка: фильтры + статус OpenStream Nexus */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-line shrink-0">
        <div className="flex items-center gap-1 bg-surface/60 p-1 rounded-sm border border-line">
          {(['all', 'unread', 'nexus'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                'px-2 py-1 text-xs font-medium rounded-xs transition-colors cursor-pointer flex items-center gap-1',
                filter === key
                  ? 'bg-primary text-primary-fg'
                  : 'text-fg-muted hover:text-fg hover:bg-surface-hover',
              )}
            >
              <span>{t(`notifications.filters.${key}`)}</span>
              {key === 'unread' && unreadCount > 0 && (
                <span className="text-2xs font-semibold">{unreadCount}</span>
              )}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={addDemoNotification}
            title={t('notifications.testDemo')}
            aria-label={t('notifications.testDemo')}
            className="p-1 rounded-sm text-fg-muted hover:text-primary hover:bg-surface-hover cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              title={t('notifications.markAllRead')}
              aria-label={t('notifications.markAllRead')}
              className="p-1 rounded-sm text-fg-muted hover:text-success hover:bg-surface-hover cursor-pointer"
            >
              <CheckCheck className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowTransport((v) => !v)}
            title={t('notifications.transportTitle')}
            aria-label={t('notifications.transportTitle')}
            aria-pressed={showTransport}
            className={cn(
              'p-1 rounded-sm transition-colors cursor-pointer',
              showTransport || transport.mode !== 'none'
                ? 'text-primary bg-surface-hover'
                : 'text-fg-muted hover:text-fg',
            )}
          >
            <Plug className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Статус-бар канала OpenStream Nexus */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-sm bg-canvas/50 border border-line/60 text-2xs text-fg-muted shrink-0">
        <span className="flex items-center gap-1 truncate">
          <BellRing aria-hidden="true" className="w-3 h-3 text-primary shrink-0" />
          <span className="truncate">
            OpenStream Nexus · {t(`notifications.modes.${transport.mode}`)}
          </span>
        </span>
        <Badge variant="glass" className="text-2xs">
          {t(`notifications.status.${transportHandle.status}`)}
        </Badge>
      </div>

      {/* Панель настройки транспорта (задел под webhook / WebSocket / SSE / Hub) */}
      {showTransport && (
        <form
          onSubmit={handleSaveTransport}
          className="flex flex-col gap-2 p-2 rounded-sm bg-surface border border-line shrink-0"
        >
          <select
            aria-label={t('notifications.transportTitle')}
            value={draftTransport.mode}
            onChange={(e) => {
              setDraftTransport({
                ...draftTransport,
                mode: e.target.value as NotificationTransportMode,
              });
              setTransportError(false);
            }}
            className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1 cursor-pointer"
          >
            {(['none', 'websocket', 'webhook', 'sse', 'hub'] as const).map((m) => (
              <option key={m} value={m}>
                {t(`notifications.modes.${m}`)}
              </option>
            ))}
          </select>

          {draftTransport.mode !== 'none' && (
            <>
              <input
                type="text"
                value={draftTransport.endpointUrl ?? ''}
                onChange={(e) => {
                  setDraftTransport({ ...draftTransport, endpointUrl: e.target.value });
                  setTransportError(false);
                }}
                placeholder={
                  draftTransport.mode === 'websocket'
                    ? 'wss://nexus.example.com/ws/notifications'
                    : 'https://nexus.example.com/api/notifications'
                }
                className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1"
              />
              <input
                type="password"
                value={draftTransport.token ?? ''}
                onChange={(e) => setDraftTransport({ ...draftTransport, token: e.target.value })}
                placeholder={t('notifications.tokenPlaceholder')}
                autoComplete="off"
                className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1"
              />
            </>
          )}

          {transportError && (
            <p role="alert" className="text-2xs text-danger">
              {t('notifications.invalidEndpoint')}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setShowTransport(false)}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" variant="primary" type="submit">
              {t('common.save')}
            </Button>
          </div>
        </form>
      )}

      {/* Лента уведомлений */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1">
        {visibleItems.length === 0 ? (
          <EmptyState
            title={t('notifications.emptyTitle')}
            description={t('notifications.emptyHint')}
            icon={<Bell aria-hidden="true" className="w-6 h-6" />}
          />
        ) : (
          visibleItems.map((item) => {
            const Icon = SEVERITY_ICON[item.severity];
            return (
              <div
                key={item.id}
                className={cn(
                  'group flex items-start justify-between gap-2 p-2 rounded-sm border transition-colors',
                  item.read
                    ? 'bg-surface/40 border-line/60 opacity-80'
                    : 'bg-surface border-line hover:border-primary/50',
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleRead(item.id)}
                  className="flex items-start gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <Icon
                    className={cn('w-4 h-4 shrink-0 mt-1', SEVERITY_COLOR[item.severity])}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      {!item.read && (
                        <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-fg truncate">
                        {item.title}
                      </span>
                    </div>
                    {item.body && (
                      <p className="text-xs text-fg-muted line-clamp-2 wrap-anywhere">
                        {item.body}
                      </p>
                    )}
                    <div className="flex items-center gap-2 pt-1 text-2xs text-fg-dim">
                      <span className="uppercase">{item.source}</span>
                      <time dateTime={item.createdAt}>
                        {formatDate(Date.parse(item.createdAt), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </time>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1 shrink-0">
                  {item.actionUrl && isSafeHttpUrl(item.actionUrl) && (
                    <a
                      href={item.actionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.actionLabel || item.title}
                      className="p-1 text-fg-muted hover:text-primary"
                    >
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={t('common.delete')}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1 text-fg-muted hover:text-danger transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
