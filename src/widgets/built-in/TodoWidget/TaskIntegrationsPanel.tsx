import React, { useState } from 'react';
import { Check, Plug, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useTranslation } from '@/core/i18n';
import {
  getTaskProviderAdapter,
  TASK_PROVIDER_LIST,
  type TaskProviderConnection,
  type TaskProviderId,
  type TaskProviderTransport,
} from '@/core/tasks/providers';
import { cn } from '@/ui/lib/cn';
import { Button } from '@/ui/primitives';

interface TaskIntegrationsPanelProps {
  connections: TaskProviderConnection[];
  syncing: boolean;
  onSaveConnections: (next: TaskProviderConnection[]) => void;
  onSyncNow: () => void;
  onClose: () => void;
}

export const TaskIntegrationsPanel: React.FC<TaskIntegrationsPanelProps> = ({
  connections,
  syncing,
  onSaveConnections,
  onSyncNow,
  onClose,
}) => {
  const { t } = useTranslation();
  const [selectedProvider, setSelectedProvider] = useState<TaskProviderId>('linear');
  const [label, setLabel] = useState('');
  const [transport, setTransport] = useState<TaskProviderTransport>('direct');
  const [config, setConfig] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const adapter = getTaskProviderAdapter(selectedProvider);

  const handleSelectProvider = (provider: TaskProviderId) => {
    setSelectedProvider(provider);
    setConfig({});
    setStatusMsg(null);
  };

  const handleAddConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    const missingRequired = adapter.fields.some((f) => f.required && !config[f.key]?.trim());
    if (missingRequired) {
      setStatusMsg({ ok: false, text: t('tasks.providers.missingFields') });
      return;
    }

    const draft: TaskProviderConnection = {
      id: `${selectedProvider}-${Date.now()}`,
      provider: selectedProvider,
      label: label.trim() || adapter.name,
      enabled: true,
      transport,
      config: { ...config },
    };

    if (transport === 'direct') {
      setTesting(true);
      const result = await adapter.testConnection(draft);
      setTesting(false);
      if (!result.ok) {
        setStatusMsg({
          ok: false,
          text: t('tasks.providers.testFailed', { error: result.error ?? 'ERROR' }),
        });
        return;
      }
    }

    onSaveConnections([...connections, draft]);
    setLabel('');
    setConfig({});
    setStatusMsg({ ok: true, text: t('tasks.providers.connected') });
  };

  const toggleEnabled = (id: string) => {
    onSaveConnections(
      connections.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)),
    );
  };

  const removeConnection = (id: string) => {
    onSaveConnections(connections.filter((c) => c.id !== id));
  };

  return (
    <div className="flex flex-col gap-3 p-3 rounded-md bg-surface border border-line">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-line">
        <div className="flex items-center gap-2 min-w-0">
          <Plug aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
          <h4 className="text-xs font-semibold text-fg truncate">
            {t('tasks.providers.title')}
          </h4>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {connections.length > 0 && (
            <button
              type="button"
              onClick={onSyncNow}
              disabled={syncing}
              aria-label={t('tasks.providers.syncNow')}
              className="p-1 rounded-sm text-fg-muted hover:text-primary hover:bg-surface-hover cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn('w-4 h-4', syncing && 'animate-spin text-primary')} />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1 rounded-sm text-fg-muted hover:text-fg hover:bg-surface-hover cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Существующие подключения */}
      {connections.length > 0 && (
        <div className="flex flex-col gap-1">
          {connections.map((conn) => (
            <div
              key={conn.id}
              className="flex items-center justify-between gap-2 p-2 rounded-sm bg-canvas/60 border border-line"
            >
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="checkbox"
                  checked={conn.enabled}
                  onChange={() => toggleEnabled(conn.id)}
                  aria-label={conn.label}
                  className="cursor-pointer"
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-fg truncate">{conn.label}</div>
                  <div className="text-2xs text-fg-muted truncate">
                    {conn.provider} · {t(`tasks.providers.transport.${conn.transport}`)}
                    {conn.lastError ? ` · ${conn.lastError}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeConnection(conn.id)}
                aria-label={t('common.delete')}
                className="p-1 text-fg-muted hover:text-danger rounded-sm cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Выбор трекера */}
      <div className="flex flex-wrap gap-1">
        {TASK_PROVIDER_LIST.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => handleSelectProvider(item.id)}
            className={cn(
              'px-2 py-1 text-xs font-medium rounded-sm border transition-colors cursor-pointer',
              selectedProvider === item.id
                ? 'bg-primary text-primary-fg border-primary'
                : 'bg-canvas text-fg-muted border-line hover:text-fg hover:border-line-hover',
            )}
          >
            {item.name}
          </button>
        ))}
      </div>

      {/* Форма подключения */}
      <form onSubmit={(e) => void handleAddConnection(e)} className="flex flex-col gap-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t('tasks.providers.labelPlaceholder', { name: adapter.name })}
            className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          />
          <select
            aria-label={t('tasks.providers.transportLabel')}
            value={transport}
            onChange={(e) => setTransport(e.target.value as TaskProviderTransport)}
            className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <option value="direct">{t('tasks.providers.transport.direct')}</option>
            <option value="hub">{t('tasks.providers.transport.hub')}</option>
          </select>
        </div>

        {adapter.fields.map((field) => (
          <label key={field.key} className="flex flex-col gap-1">
            <span className="text-2xs font-medium text-fg-muted">{t(field.labelKey)}</span>
            <input
              type={field.secret ? 'password' : 'text'}
              value={config[field.key] ?? ''}
              onChange={(e) => setConfig((prev) => ({ ...prev, [field.key]: e.target.value }))}
              placeholder={field.placeholder}
              autoComplete="off"
              className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            />
          </label>
        ))}

        {statusMsg && (
          <p
            role="status"
            className={cn(
              'text-xs flex items-center gap-1',
              statusMsg.ok ? 'text-success' : 'text-danger',
            )}
          >
            {statusMsg.ok && <Check aria-hidden="true" className="w-3 h-3 shrink-0" />}
            <span>{statusMsg.text}</span>
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            size="sm"
            variant="primary"
            type="submit"
            disabled={testing}
            icon={<Plus className="w-4 h-4" />}
          >
            {testing ? t('tasks.providers.testing') : t('tasks.providers.connect')}
          </Button>
        </div>
      </form>
    </div>
  );
};
