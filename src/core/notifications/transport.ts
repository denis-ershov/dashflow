import { isSafeHttpUrl } from '@/core/network';
import type {
  NotificationItem,
  NotificationTransportConfig,
  NotificationTransportStatus,
} from './types';

export interface NotificationTransportHandle {
  readonly status: NotificationTransportStatus;
  readonly mode: NotificationTransportConfig['mode'];
  disconnect(): void;
}

/**
 * Контракт подключения внешнего потока уведомлений (OpenStream Nexus / webhook / WebSocket / SSE).
 * На текущем этапе валидирует конфигурацию и подготавливает жизненный цикл подключения;
 * фактическая подписка на сокет/вебхук подключается здесь без изменения UI виджета.
 */
export function isValidTransportEndpoint(
  mode: NotificationTransportConfig['mode'],
  endpointUrl?: string,
): boolean {
  if (mode === 'none') return true;
  if (!endpointUrl?.trim()) return false;
  const trimmed = endpointUrl.trim();
  if (mode === 'websocket') {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'wss:' || parsed.protocol === 'ws:';
    } catch {
      return false;
    }
  }
  return isSafeHttpUrl(trimmed);
}

export function createNotificationTransport(
  config: NotificationTransportConfig,
  _onIncoming: (item: NotificationItem) => void,
): NotificationTransportHandle {
  if (config.mode === 'none') {
    return { status: 'idle', mode: 'none', disconnect: () => undefined };
  }
  const valid = isValidTransportEndpoint(config.mode, config.endpointUrl);
  return {
    status: valid ? 'configured' : 'error',
    mode: config.mode,
    disconnect: () => undefined,
  };
}
