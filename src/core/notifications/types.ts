export type NotificationSeverity = 'info' | 'success' | 'warning' | 'error';

export type NotificationSource = 'nexus' | 'reminders' | 'tasks' | 'calendar' | 'system';

export interface NotificationItem {
  id: string;
  title: string;
  body?: string;
  severity: NotificationSeverity;
  source: NotificationSource;
  createdAt: string;
  read: boolean;
  archived?: boolean;
  actionUrl?: string;
  actionLabel?: string;
}

/**
 * Транспорт доставки внешних уведомлений (задел под OpenStream Nexus).
 * - 'none' — только локальные события (напоминания, задачи, тесты)
 * - 'webhook' — приём событий через HTTP webhook / Hub relay
 * - 'websocket' — постоянное WS-подключение (OpenStream Nexus)
 * - 'sse' — Server-Sent Events поток
 * - 'hub' — доставка через DashFlow Hub
 */
export type NotificationTransportMode = 'none' | 'webhook' | 'websocket' | 'sse' | 'hub';

export interface NotificationTransportConfig {
  mode: NotificationTransportMode;
  endpointUrl?: string;
  token?: string;
  channel?: string;
}

export type NotificationTransportStatus = 'idle' | 'configured' | 'connected' | 'error';
