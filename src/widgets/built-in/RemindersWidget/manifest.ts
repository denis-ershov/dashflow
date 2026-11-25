import type { WidgetDefinition } from '@/core/widget';

export interface RemindersWidgetSettings {
  defaultTab?: 'upcoming' | 'overdue' | 'done';
}

export const remindersManifest: WidgetDefinition<RemindersWidgetSettings> = {
  id: 'reminders',
  nameKey: 'widgets.reminders',
  descriptionKey: 'widgetDesc.reminders',
  version: '1.0.0',
  iconName: 'Bell',
  category: 'productivity',
  surface: 'panel',
  permissions: ['storage', 'network'],
  size: {
    defaultW: 4,
    defaultH: 4,
    minW: 3,
    minH: 3,
  },
  load: () => import('./RemindersWidget').then((m) => ({ default: m.RemindersWidget })),
};
