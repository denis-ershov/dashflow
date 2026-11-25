/**
 * Типизированный реестр ключей локального хранилища DashFlow
 */
export const STORAGE_KEYS = {
  /** Основное состояние сетки, инстансов виджетов и раскладок */
  DASHBOARD: 'dashflow_dashboard_store',
  /** Резервная копия состояния v1 для безопасного отката (Правило 51) */
  DASHBOARD_BACKUP_V1: 'dashflow_backup_v1',
  /** Снимок Zustand v2 на момент первого обновления до Spaces. */
  DASHBOARD_BACKUP_V2: 'dashflow_backup_v2',
  /** Состояние темы и внешнего вида */
  THEME: 'dashflow_theme_store',
  /** Резервная копия темы v1 */
  THEME_BACKUP_V1: 'dashflow_theme_backup_v1',
  /** Общие настройки приложения (язык, анимации, масштаб) */
  APP_SETTINGS: 'dashflow_app_settings',
  /** Глобальная настройка плотности отступов интерфейса. */
  APP_DENSITY: 'app_density',
  /** Необязательный город для виджета погоды. */
  APP_CITY: 'app_city',
  /** Пользовательские обои (IndexedDB) */
  WALLPAPER_BLOB: 'dashflow_wallpaper_blob',
  /** Кеш прогноза погоды (IndexedDB) */
  WEATHER_CACHE: 'dashflow_weather_cache',
  /** Заголовки уже загруженных RSS-материалов для утреннего дайджеста. */
  RSS_HEADLINES_CACHE: 'dashflow_rss_headlines',
  /** Снимок прежних ключей на момент их переноса из активного хранилища. */
  LEGACY_WIDGET_CONTENT_ARCHIVE: 'dashflow_legacy_widget_content_archive',
  /** Данные виджета Todo */
  TODO_ITEMS: 'dashflow_widget_todo_items',
  /** Подключения внешних трекеров задач (Linear, Jira, Notion, Trello, Asana, YouGile) */
  TASK_PROVIDERS: 'dashflow_task_providers',
  /** Кеш задач, синхронизированных из внешних трекеров */
  TASK_PROVIDERS_CACHE: 'dashflow_task_providers_cache',
  /** Подключённые календари (Google Calendar, Apple iCloud, iCal) */
  CALENDAR_SOURCES: 'dashflow_calendar_sources',
  /** Локальные и внешние уведомления (Центр уведомлений / OpenStream Nexus) */
  NOTIFICATIONS_STORE: 'dashflow_notifications_store',
  /** Настройки транспорта уведомлений (webhook / websocket / sse / hub) */
  NOTIFICATIONS_TRANSPORT: 'dashflow_notifications_transport',
  /** Данные трекера привычек */
  HABIT_ITEMS: 'dashflow_widget_habit_items',
  /** Данные виджета Заметок */
  NOTES_CONTENT: 'dashflow_widget_notes_content',
  /** Данные виджета Быстрых Ссылок */
  QUICK_LINKS: 'dashflow_widget_quick_links',
  /** Состояние виджета Помодоро */
  POMODORO_STATE: 'dashflow_widget_pomodoro_state',
  /** Пользовательские декларативные плагины */
  CUSTOM_PLUGINS: 'dashflow_custom_plugins',
  /** Предоставленные права доступа для виджетов и плагинов */
  PERMISSION_GRANTS: 'dashflow_permission_grants',
  /** Префикс данных плагинов */
  PLUGIN_DATA_PREFIX: 'dashflow_plugin_',
  /** Журнал сбоев и диагностических событий для мониторинга здоровья */
  CRASH_LOGS_V1: 'dashflow_crash_logs_v1',
  /** Пользовательские переопределения флагов функциональности */
  FEATURE_FLAGS: 'dashflow_feature_flags',
} as const;

export type KnownStorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];
export type StorageKey = KnownStorageKey | (string & {});
