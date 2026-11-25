import { StorageAdapter } from '@/core/storage/StorageAdapter';
import { STORAGE_KEYS } from '@/core/storage/keys';
import { getTaskProviderAdapter } from './adapters';
import type { ExternalTask, TaskProviderConnection, UnifiedTaskStatus } from './types';

export async function loadTaskConnections(): Promise<TaskProviderConnection[]> {
  return StorageAdapter.get<TaskProviderConnection[]>(STORAGE_KEYS.TASK_PROVIDERS, []);
}

export async function saveTaskConnections(connections: TaskProviderConnection[]): Promise<void> {
  await StorageAdapter.set(STORAGE_KEYS.TASK_PROVIDERS, connections);
}

export async function loadCachedExternalTasks(): Promise<ExternalTask[]> {
  return StorageAdapter.get<ExternalTask[]>(STORAGE_KEYS.TASK_PROVIDERS_CACHE, []);
}

export async function saveCachedExternalTasks(tasks: ExternalTask[]): Promise<void> {
  await StorageAdapter.set(STORAGE_KEYS.TASK_PROVIDERS_CACHE, tasks);
}

/**
 * Синхронизирует все включённые подключения трекеров задач.
 * Ошибки отдельного провайдера не блокируют остальные источники.
 */
export async function syncAllTaskConnections(
  connections: TaskProviderConnection[],
): Promise<{ tasks: ExternalTask[]; connections: TaskProviderConnection[] }> {
  const active = connections.filter((c) => c.enabled);
  const results = await Promise.all(
    active.map(async (conn) => {
      const adapter = getTaskProviderAdapter(conn.provider);
      try {
        const fetched = await adapter.fetchTasks(conn);
        return {
          connectionId: conn.id,
          tasks: fetched,
          lastSyncAt: new Date().toISOString(),
          lastError: undefined,
        };
      } catch (err) {
        return {
          connectionId: conn.id,
          tasks: [] as ExternalTask[],
          lastSyncAt: conn.lastSyncAt,
          lastError: err instanceof Error ? err.message : 'SYNC_ERROR',
        };
      }
    }),
  );

  const byId = new Map(results.map((r) => [r.connectionId, r]));
  const updatedConnections = connections.map((conn) => {
    const res = byId.get(conn.id);
    if (!res) return conn;
    return { ...conn, lastSyncAt: res.lastSyncAt, lastError: res.lastError };
  });

  const allTasks = results.flatMap((r) => r.tasks);
  await Promise.all([
    saveTaskConnections(updatedConnections),
    saveCachedExternalTasks(allTasks),
  ]);

  return { tasks: allTasks, connections: updatedConnections };
}

export async function updateExternalTaskStatus(
  connections: TaskProviderConnection[],
  task: ExternalTask,
  nextStatus: UnifiedTaskStatus,
): Promise<boolean> {
  const conn = connections.find((c) => c.id === task.connectionId && c.enabled);
  if (!conn) return false;
  const adapter = getTaskProviderAdapter(conn.provider);
  if (!adapter.updateTaskStatus) return false;
  try {
    return await adapter.updateTaskStatus(conn, task.externalId, nextStatus);
  } catch {
    return false;
  }
}
