import { isSafeHttpUrl } from '@/core/network';
import type { ItemPriority } from '@/core/items';
import type {
  CreateExternalTaskInput,
  TaskProviderAdapter,
  TaskProviderConnection,
  TaskProviderId,
  UnifiedTaskStatus,
} from './types';

const REQUEST_TIMEOUT_MS = 12_000;

/**
 * Единая обёртка сетевых вызовов для провайдеров.
 * Закладывает точку расширения под transport === 'hub'.
 */
async function providerJsonFetch<T>(
  connection: TaskProviderConnection,
  url: string,
  init: RequestInit = {},
): Promise<T> {
  if (connection.transport === 'hub') {
    throw new Error('HUB_TRANSPORT_NOT_CONFIGURED');
  }
  if (!isSafeHttpUrl(url)) {
    throw new Error('INVALID_PROVIDER_URL');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP_${response.status}`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeStatusText(raw?: string): UnifiedTaskStatus {
  const s = (raw ?? '').toLowerCase();
  // Поддержка англоязычных и русскоязычных названий колонок (готово / выполнено / закрыто)
  if (
    /done|complete|closed|cancel|\u0433\u043e\u0442\u043e\u0432|\u0432\u044b\u043f\u043e\u043b\u043d|\u0437\u0430\u043a\u0440\u044b\u0442/i.test(
      s,
    )
  ) {
    return 'done';
  }
  // В работе / в процессе
  if (
    /progress|doing|review|active|\u0440\u0430\u0431\u043e\u0442|\u043f\u0440\u043e\u0446\u0435\u0441\u0441/i.test(
      s,
    )
  ) {
    return 'doing';
  }
  return 'todo';
}

function normalizePriorityText(raw?: string | number): ItemPriority {
  if (typeof raw === 'number') {
    if (raw === 1 || raw === 2) return 'high';
    if (raw === 4) return 'low';
    return 'medium';
  }
  const p = (raw ?? '').toLowerCase();
  if (/urgent|high|crit|\u0432\u044b\u0441\u043e\u043a/i.test(p)) {
    return 'high';
  }
  if (/low|minor|\u043d\u0438\u0437\u043a/i.test(p)) {
    return 'low';
  }
  return 'medium';
}

function makeTaskId(provider: TaskProviderId, connectionId: string, externalId: string): string {
  return `${provider}:${connectionId}:${externalId}`;
}

/* ── 1. Linear (GraphQL API) ─────────────────────────────────────────────── */
const linearAdapter: TaskProviderAdapter = {
  id: 'linear',
  name: 'Linear',
  badgeColor: '#5E6AD2',
  fields: [
    {
      key: 'apiKey',
      labelKey: 'tasks.providers.fields.apiKey',
      placeholder: 'lin_api_...',
      secret: true,
      required: true,
    },
  ],
  async testConnection(connection) {
    try {
      const apiKey = connection.config.apiKey?.trim();
      if (!apiKey) return { ok: false, error: 'MISSING_API_KEY' };
      const res = await providerJsonFetch<{
        data?: { viewer?: { id?: string } };
        errors?: unknown[];
      }>(connection, 'https://api.linear.app/graphql', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: apiKey },
        body: JSON.stringify({ query: '{ viewer { id name } }' }),
      });
      return res.data?.viewer?.id ? { ok: true } : { ok: false, error: 'AUTH_FAILED' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    }
  },
  async fetchTasks(connection) {
    const apiKey = connection.config.apiKey?.trim();
    if (!apiKey) return [];
    const query = `query {
      issues(first: 40, orderBy: updatedAt) {
        nodes {
          id
          identifier
          title
          url
          priority
          dueDate
          updatedAt
          state { name type }
          team { name }
        }
      }
    }`;
    const res = await providerJsonFetch<{
      data?: {
        issues?: {
          nodes?: Array<{
            id: string;
            identifier?: string;
            title: string;
            url?: string;
            priority?: number;
            dueDate?: string;
            updatedAt?: string;
            state?: { name?: string; type?: string };
            team?: { name?: string };
          }>;
        };
      };
    }>(connection, 'https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: apiKey },
      body: JSON.stringify({ query }),
    });

    const nodes = res.data?.issues?.nodes ?? [];
    return nodes.map((issue) => {
      const stateType = issue.state?.type ?? issue.state?.name ?? '';
      const status: UnifiedTaskStatus =
        stateType === 'completed' || stateType === 'canceled'
          ? 'done'
          : stateType === 'started'
            ? 'doing'
            : normalizeStatusText(issue.state?.name);
      return {
        id: makeTaskId('linear', connection.id, issue.id),
        externalId: issue.id,
        provider: 'linear',
        connectionId: connection.id,
        sourceLabel: connection.label || 'Linear',
        title: issue.identifier ? `[${issue.identifier}] ${issue.title}` : issue.title,
        status,
        priority: normalizePriorityText(issue.priority),
        url: issue.url && isSafeHttpUrl(issue.url) ? issue.url : undefined,
        dueAt: issue.dueDate || undefined,
        project: issue.team?.name,
        updatedAt: issue.updatedAt,
      };
    });
  },
};

/* ── 2. Jira (REST API v3) ───────────────────────────────────────────────── */
function jiraAuthHeader(connection: TaskProviderConnection): string {
  const email = connection.config.email?.trim() ?? '';
  const token = connection.config.apiToken?.trim() ?? '';
  return `Basic ${btoa(`${email}:${token}`)}`;
}

function jiraBaseUrl(connection: TaskProviderConnection): string {
  const raw = (connection.config.domain ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

const jiraAdapter: TaskProviderAdapter = {
  id: 'jira',
  name: 'Jira',
  badgeColor: '#2684FF',
  fields: [
    {
      key: 'domain',
      labelKey: 'tasks.providers.fields.domain',
      placeholder: 'company.atlassian.net',
      required: true,
    },
    {
      key: 'email',
      labelKey: 'tasks.providers.fields.email',
      placeholder: 'you@company.com',
      required: true,
    },
    {
      key: 'apiToken',
      labelKey: 'tasks.providers.fields.apiToken',
      placeholder: 'ATATT3x...',
      secret: true,
      required: true,
    },
    {
      key: 'jql',
      labelKey: 'tasks.providers.fields.jql',
      placeholder: 'assignee = currentUser() ORDER BY updated DESC',
    },
  ],
  async testConnection(connection) {
    try {
      const base = jiraBaseUrl(connection);
      await providerJsonFetch(connection, `${base}/rest/api/3/myself`, {
        headers: { Authorization: jiraAuthHeader(connection), Accept: 'application/json' },
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    }
  },
  async fetchTasks(connection) {
    const base = jiraBaseUrl(connection);
    const jql = connection.config.jql?.trim() || 'assignee = currentUser() ORDER BY updated DESC';
    const url = `${base}/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=40&fields=summary,status,priority,duedate,updated,project`;
    const res = await providerJsonFetch<{
      issues?: Array<{
        id: string;
        key: string;
        fields?: {
          summary?: string;
          status?: { name?: string; statusCategory?: { key?: string } };
          priority?: { name?: string };
          duedate?: string;
          updated?: string;
          project?: { name?: string };
        };
      }>;
    }>(connection, url, {
      headers: { Authorization: jiraAuthHeader(connection), Accept: 'application/json' },
    });

    return (res.issues ?? []).map((issue) => {
      const cat = issue.fields?.status?.statusCategory?.key;
      const status: UnifiedTaskStatus =
        cat === 'done'
          ? 'done'
          : cat === 'indeterminate'
            ? 'doing'
            : normalizeStatusText(issue.fields?.status?.name);
      const browseUrl = `${base}/browse/${issue.key}`;
      return {
        id: makeTaskId('jira', connection.id, issue.id),
        externalId: issue.key,
        provider: 'jira',
        connectionId: connection.id,
        sourceLabel: connection.label || 'Jira',
        title: `[${issue.key}] ${issue.fields?.summary ?? issue.key}`,
        status,
        priority: normalizePriorityText(issue.fields?.priority?.name),
        url: isSafeHttpUrl(browseUrl) ? browseUrl : undefined,
        dueAt: issue.fields?.duedate || undefined,
        project: issue.fields?.project?.name,
        updatedAt: issue.fields?.updated,
      };
    });
  },
};

/* ── 3. Notion (Databases API) ───────────────────────────────────────────── */
const notionAdapter: TaskProviderAdapter = {
  id: 'notion',
  name: 'Notion',
  badgeColor: '#E5E7EB',
  fields: [
    {
      key: 'token',
      labelKey: 'tasks.providers.fields.apiToken',
      placeholder: 'ntn_... / secret_...',
      secret: true,
      required: true,
    },
    {
      key: 'databaseId',
      labelKey: 'tasks.providers.fields.databaseId',
      placeholder: '32-char database ID',
      required: true,
    },
  ],
  async testConnection(connection) {
    try {
      const token = connection.config.token?.trim();
      const dbId = connection.config.databaseId?.trim();
      if (!token || !dbId) return { ok: false, error: 'MISSING_CONFIG' };
      await providerJsonFetch(
        connection,
        `https://api.notion.com/v1/databases/${encodeURIComponent(dbId)}`,
        {
          headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28' },
        },
      );
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    }
  },
  async fetchTasks(connection) {
    const token = connection.config.token?.trim();
    const dbId = connection.config.databaseId?.trim();
    if (!token || !dbId) return [];
    const res = await providerJsonFetch<{
      results?: Array<{
        id: string;
        url?: string;
        last_edited_time?: string;
        properties?: Record<
          string,
          {
            type?: string;
            title?: Array<{ plain_text?: string }>;
            status?: { name?: string };
            select?: { name?: string };
            checkbox?: boolean;
            date?: { start?: string };
          }
        >;
      }>;
    }>(connection, `https://api.notion.com/v1/databases/${encodeURIComponent(dbId)}/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ page_size: 40 }),
    });

    return (res.results ?? []).map((page) => {
      const props = page.properties ?? {};
      let title = 'Notion task';
      let status: UnifiedTaskStatus = 'todo';
      let priority: ItemPriority = 'medium';
      let dueAt: string | undefined;

      for (const [key, prop] of Object.entries(props)) {
        if (prop.type === 'title' && prop.title?.length) {
          title =
            prop.title
              .map((t) => t.plain_text ?? '')
              .join('')
              .trim() || title;
        } else if (prop.type === 'status' && prop.status?.name) {
          status = normalizeStatusText(prop.status.name);
        } else if (prop.type === 'checkbox' && prop.checkbox === true) {
          status = 'done';
        } else if (prop.type === 'select' && prop.select?.name && /prior/i.test(key)) {
          priority = normalizePriorityText(prop.select.name);
        } else if (prop.type === 'date' && prop.date?.start && !dueAt) {
          dueAt = prop.date.start;
        }
      }

      return {
        id: makeTaskId('notion', connection.id, page.id),
        externalId: page.id,
        provider: 'notion',
        connectionId: connection.id,
        sourceLabel: connection.label || 'Notion',
        title,
        status,
        priority,
        url: page.url && isSafeHttpUrl(page.url) ? page.url : undefined,
        dueAt,
        updatedAt: page.last_edited_time,
      };
    });
  },
};

/* ── 4. Trello (REST API v1) ─────────────────────────────────────────────── */
const trelloAdapter: TaskProviderAdapter = {
  id: 'trello',
  name: 'Trello',
  badgeColor: '#0079BF',
  fields: [
    {
      key: 'apiKey',
      labelKey: 'tasks.providers.fields.apiKey',
      placeholder: 'Trello API Key',
      secret: true,
      required: true,
    },
    {
      key: 'token',
      labelKey: 'tasks.providers.fields.apiToken',
      placeholder: 'Trello Token',
      secret: true,
      required: true,
    },
    {
      key: 'boardId',
      labelKey: 'tasks.providers.fields.boardId',
      placeholder: 'Board shortLink or ID',
      required: true,
    },
  ],
  async testConnection(connection) {
    try {
      const { apiKey, token, boardId } = connection.config;
      if (!apiKey?.trim() || !token?.trim() || !boardId?.trim()) {
        return { ok: false, error: 'MISSING_CONFIG' };
      }
      await providerJsonFetch(
        connection,
        `https://api.trello.com/1/boards/${encodeURIComponent(boardId.trim())}?fields=name&key=${encodeURIComponent(apiKey.trim())}&token=${encodeURIComponent(token.trim())}`,
      );
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    }
  },
  async fetchTasks(connection) {
    const apiKey = connection.config.apiKey?.trim();
    const token = connection.config.token?.trim();
    const boardId = connection.config.boardId?.trim();
    if (!apiKey || !token || !boardId) return [];
    const auth = `key=${encodeURIComponent(apiKey)}&token=${encodeURIComponent(token)}`;
    const [lists, cards] = await Promise.all([
      providerJsonFetch<Array<{ id: string; name: string }>>(
        connection,
        `https://api.trello.com/1/boards/${encodeURIComponent(boardId)}/lists?fields=name&${auth}`,
      ),
      providerJsonFetch<
        Array<{
          id: string;
          name: string;
          idList: string;
          due?: string;
          dueComplete?: boolean;
          shortUrl?: string;
          dateLastActivity?: string;
        }>
      >(
        connection,
        `https://api.trello.com/1/boards/${encodeURIComponent(boardId)}/cards?fields=name,idList,due,dueComplete,shortUrl,dateLastActivity&${auth}`,
      ),
    ]);

    const listNames = new Map(lists.map((l) => [l.id, l.name]));
    return cards.slice(0, 40).map((card) => ({
      id: makeTaskId('trello', connection.id, card.id),
      externalId: card.id,
      provider: 'trello',
      connectionId: connection.id,
      sourceLabel: connection.label || 'Trello',
      title: card.name,
      status: card.dueComplete ? 'done' : normalizeStatusText(listNames.get(card.idList)),
      priority: 'medium',
      url: card.shortUrl && isSafeHttpUrl(card.shortUrl) ? card.shortUrl : undefined,
      dueAt: card.due || undefined,
      project: listNames.get(card.idList),
      updatedAt: card.dateLastActivity,
    }));
  },
};

/* ── 5. Asana (REST API v1) ──────────────────────────────────────────────── */
const asanaAdapter: TaskProviderAdapter = {
  id: 'asana',
  name: 'Asana',
  badgeColor: '#F06A6A',
  fields: [
    {
      key: 'token',
      labelKey: 'tasks.providers.fields.apiToken',
      placeholder: 'Personal Access Token',
      secret: true,
      required: true,
    },
    {
      key: 'projectId',
      labelKey: 'tasks.providers.fields.projectId',
      placeholder: 'Asana Project GID',
      required: true,
    },
  ],
  async testConnection(connection) {
    try {
      const token = connection.config.token?.trim();
      if (!token) return { ok: false, error: 'MISSING_API_KEY' };
      await providerJsonFetch(connection, 'https://app.asana.com/api/1.0/users/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    }
  },
  async fetchTasks(connection) {
    const token = connection.config.token?.trim();
    const projectId = connection.config.projectId?.trim();
    if (!token || !projectId) return [];
    const res = await providerJsonFetch<{
      data?: Array<{
        gid: string;
        name: string;
        completed?: boolean;
        due_on?: string;
        modified_at?: string;
        permalink_url?: string;
      }>;
    }>(
      connection,
      `https://app.asana.com/api/1.0/projects/${encodeURIComponent(projectId)}/tasks?opt_fields=name,completed,due_on,modified_at,permalink_url&limit=40`,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    return (res.data ?? []).map((task) => ({
      id: makeTaskId('asana', connection.id, task.gid),
      externalId: task.gid,
      provider: 'asana',
      connectionId: connection.id,
      sourceLabel: connection.label || 'Asana',
      title: task.name,
      status: task.completed ? 'done' : 'todo',
      priority: 'medium',
      url: task.permalink_url && isSafeHttpUrl(task.permalink_url) ? task.permalink_url : undefined,
      dueAt: task.due_on || undefined,
      updatedAt: task.modified_at,
    }));
  },
  async createTask(connection, input: CreateExternalTaskInput) {
    const token = connection.config.token?.trim();
    const projectId = connection.config.projectId?.trim();
    if (!token || !projectId) return null;
    const res = await providerJsonFetch<{
      data?: { gid: string; name: string; permalink_url?: string };
    }>(connection, 'https://app.asana.com/api/1.0/tasks', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: {
          name: input.title,
          projects: [projectId],
          ...(input.dueAt ? { due_on: input.dueAt.slice(0, 10) } : {}),
        },
      }),
    });
    if (!res.data?.gid) return null;
    return {
      id: makeTaskId('asana', connection.id, res.data.gid),
      externalId: res.data.gid,
      provider: 'asana',
      connectionId: connection.id,
      sourceLabel: connection.label || 'Asana',
      title: res.data.name,
      status: 'todo',
      priority: input.priority ?? 'medium',
      url: res.data.permalink_url,
    };
  },
  async updateTaskStatus(connection, externalId, status) {
    const token = connection.config.token?.trim();
    if (!token) return false;
    await providerJsonFetch(
      connection,
      `https://app.asana.com/api/1.0/tasks/${encodeURIComponent(externalId)}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: { completed: status === 'done' } }),
      },
    );
    return true;
  },
};

/* ── 6. YouGile (REST API v2) ────────────────────────────────────────────── */
const yougileAdapter: TaskProviderAdapter = {
  id: 'yougile',
  name: 'YouGile',
  badgeColor: '#4FB477',
  fields: [
    {
      key: 'apiKey',
      labelKey: 'tasks.providers.fields.apiKey',
      placeholder: 'YouGile API Key',
      secret: true,
      required: true,
    },
    {
      key: 'columnId',
      labelKey: 'tasks.providers.fields.columnId',
      placeholder: 'Column UUID (optional)',
    },
  ],
  async testConnection(connection) {
    try {
      const apiKey = connection.config.apiKey?.trim();
      if (!apiKey) return { ok: false, error: 'MISSING_API_KEY' };
      await providerJsonFetch(connection, 'https://ru.yougile.com/api-v2/projects?limit=1', {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'NETWORK_ERROR' };
    }
  },
  async fetchTasks(connection) {
    const apiKey = connection.config.apiKey?.trim();
    if (!apiKey) return [];
    const columnId = connection.config.columnId?.trim();
    const qs = columnId ? `?columnId=${encodeURIComponent(columnId)}&limit=40` : '?limit=40';
    const res = await providerJsonFetch<{
      content?: Array<{
        id: string;
        title: string;
        completed?: boolean;
        archived?: boolean;
        deadline?: { deadline?: number };
        timestamp?: number;
      }>;
    }>(connection, `https://ru.yougile.com/api-v2/tasks${qs}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    return (res.content ?? [])
      .filter((t) => !t.archived)
      .map((task) => ({
        id: makeTaskId('yougile', connection.id, task.id),
        externalId: task.id,
        provider: 'yougile',
        connectionId: connection.id,
        sourceLabel: connection.label || 'YouGile',
        title: task.title,
        status: task.completed ? 'done' : 'todo',
        priority: 'medium',
        dueAt: task.deadline?.deadline ? new Date(task.deadline.deadline).toISOString() : undefined,
        updatedAt: task.timestamp ? new Date(task.timestamp).toISOString() : undefined,
      }));
  },
  async updateTaskStatus(connection, externalId, status) {
    const apiKey = connection.config.apiKey?.trim();
    if (!apiKey) return false;
    await providerJsonFetch(
      connection,
      `https://ru.yougile.com/api-v2/tasks/${encodeURIComponent(externalId)}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: status === 'done' }),
      },
    );
    return true;
  },
};

export const TASK_PROVIDER_ADAPTERS: Record<TaskProviderId, TaskProviderAdapter> = {
  linear: linearAdapter,
  jira: jiraAdapter,
  notion: notionAdapter,
  trello: trelloAdapter,
  asana: asanaAdapter,
  yougile: yougileAdapter,
};

export const TASK_PROVIDER_LIST: readonly TaskProviderAdapter[] = [
  linearAdapter,
  jiraAdapter,
  notionAdapter,
  trelloAdapter,
  asanaAdapter,
  yougileAdapter,
];

export function getTaskProviderAdapter(id: TaskProviderId): TaskProviderAdapter {
  return TASK_PROVIDER_ADAPTERS[id];
}
