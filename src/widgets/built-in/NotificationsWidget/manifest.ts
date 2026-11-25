import type { WidgetDefinition } from '@/core/widget';

export interface NotificationsWidgetSettings {
  defaultFilter?: 'all' | 'unread' | 'nexus';
}

export const notificationsManifest: WidgetDefinition<NotificationsWidgetSettings> = {
  id: 'notifications',
  nameKey: 'widgets.notifications',
  descriptionKey: 'widgetDesc.notifications',
  version: '1.0.0',
  iconName: 'BellRing',
  category: 'productivity',
  surface: 'panel',
  permissions: ['storage'],
  size: {
    defaultW: 4,
    defaultH: 4,
    minW: 3,
    minH: 3,
  },
  load: () => import('./NotificationsWidget').then((m) => ({ default: m.NotificationsWidget })),
};
