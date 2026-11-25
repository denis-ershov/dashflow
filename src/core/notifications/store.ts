import { StorageAdapter } from '@/core/storage/StorageAdapter';
import { STORAGE_KEYS } from '@/core/storage/keys';
import type { NotificationItem, NotificationTransportConfig } from './types';

const MAX_NOTIFICATIONS = 100;

export async function loadNotifications(): Promise<NotificationItem[]> {
  return StorageAdapter.get<NotificationItem[]>(STORAGE_KEYS.NOTIFICATIONS_STORE, []);
}

export async function saveNotifications(items: NotificationItem[]): Promise<void> {
  await StorageAdapter.set(STORAGE_KEYS.NOTIFICATIONS_STORE, items.slice(0, MAX_NOTIFICATIONS));
}

export async function loadNotificationTransport(): Promise<NotificationTransportConfig> {
  return StorageAdapter.get<NotificationTransportConfig>(STORAGE_KEYS.NOTIFICATIONS_TRANSPORT, {
    mode: 'none',
  });
}

export async function saveNotificationTransport(
  config: NotificationTransportConfig,
): Promise<void> {
  await StorageAdapter.set(STORAGE_KEYS.NOTIFICATIONS_TRANSPORT, config);
}
