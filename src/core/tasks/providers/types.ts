import type { TranslationKey } from '@/core/i18n';
import type { ItemPriority } from '@/core/items';

export const TASK_PROVIDER_IDS = [
  'linear',
  'jira',
  'notion',
  'trello',
  'asana',
  'yougile',
] as const;

export type TaskProviderId = (typeof TASK_PROVIDER_IDS)[number];

/**
 * Транспорт выполнения запросов интеграции:
 * - 'direct' — напрямую из расширения (API-токены в локальном хранилище)
 * - 'hub' — проксирование через DashFlow Hub (точка расширения для OAuth, вебхуков и двустороннего синка)
 */
export type TaskProviderTransport = 'direct' | 'hub';

export type UnifiedTaskStatus = 'todo' | 'doing' | 'done';

export interface ExternalTask {
  /** Уникальный составной ID: `${provider}:${connectionId}:${externalId}` */
  id: string;
  externalId: string;
  provider: TaskProviderId;
  connectionId: string;
  sourceLabel: string;
  title: string;
  status: UnifiedTaskStatus;
  priority: ItemPriority;
  url?: string;
  dueAt?: string;
  project?: string;
  updatedAt?: string;
}

export interface TaskProviderFieldSpec {
  key: string;
  labelKey: TranslationKey;
  placeholder: string;
  secret?: boolean;
  required?: boolean;
}

export interface TaskProviderConnection {
  id: string;
  provider: TaskProviderId;
  label: string;
  enabled: boolean;
  transport: TaskProviderTransport;
  /** Конфигурация подключения (токены/домены хранятся только локально, не логируются) */
  config: Record<string, string>;
  lastSyncAt?: string;
  lastError?: string;
}

export interface CreateExternalTaskInput {
  title: string;
  priority?: ItemPriority;
  dueAt?: string;
}

export interface TaskProviderAdapter {
  readonly id: TaskProviderId;
  readonly name: string;
  readonly badgeColor: string;
  readonly fields: readonly TaskProviderFieldSpec[];
  testConnection(connection: TaskProviderConnection): Promise<{ ok: boolean; error?: string }>;
  fetchTasks(connection: TaskProviderConnection): Promise<ExternalTask[]>;
  createTask?(
    connection: TaskProviderConnection,
    input: CreateExternalTaskInput,
  ): Promise<ExternalTask | null>;
  updateTaskStatus?(
    connection: TaskProviderConnection,
    externalId: string,
    status: UnifiedTaskStatus,
  ): Promise<boolean>;
}
