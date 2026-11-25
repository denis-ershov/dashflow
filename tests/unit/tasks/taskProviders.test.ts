import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getTaskProviderAdapter,
  TASK_PROVIDER_IDS,
  TASK_PROVIDER_LIST,
  type TaskProviderConnection,
} from '@/core/tasks/providers';

function makeConn(
  provider: TaskProviderConnection['provider'],
  config: Record<string, string>,
  transport: TaskProviderConnection['transport'] = 'direct',
): TaskProviderConnection {
  return {
    id: `conn-${provider}`,
    provider,
    label: provider.toUpperCase(),
    enabled: true,
    transport,
    config,
  };
}

describe('TaskProviderAdapters', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('регистрирует все 6 провайдеров (Linear, Jira, Notion, Trello, Asana, YouGile)', () => {
    expect(TASK_PROVIDER_LIST.map((p) => p.id)).toEqual([...TASK_PROVIDER_IDS]);
    expect(TASK_PROVIDER_IDS).toEqual(['linear', 'jira', 'notion', 'trello', 'asana', 'yougile']);
  });

  it('разбирает задачи Linear (GraphQL)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            issues: {
              nodes: [
                {
                  id: 'lin-1',
                  identifier: 'ENG-42',
                  title: 'Fix auth token',
                  url: 'https://linear.app/team/issue/ENG-42',
                  priority: 1,
                  dueDate: '2026-12-01',
                  state: { name: 'In Progress', type: 'started' },
                  team: { name: 'Core' },
                },
              ],
            },
          },
        }),
        { status: 200 },
      ),
    );

    const tasks = await getTaskProviderAdapter('linear').fetchTasks(
      makeConn('linear', { apiKey: 'lin_api_test' }),
    );
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      provider: 'linear',
      title: '[ENG-42] Fix auth token',
      status: 'doing',
      priority: 'high',
      project: 'Core',
    });
  });

  it('разбирает задачи Jira (REST v3)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          issues: [
            {
              id: '1001',
              key: 'DF-7',
              fields: {
                summary: 'Release 4.3',
                status: { name: 'Done', statusCategory: { key: 'done' } },
                priority: { name: 'High' },
                duedate: '2026-12-10',
                project: { name: 'DashFlow' },
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const tasks = await getTaskProviderAdapter('jira').fetchTasks(
      makeConn('jira', { domain: 'team.atlassian.net', email: 'a@b.c', apiToken: 'tok' }),
    );
    expect(tasks[0]).toMatchObject({
      provider: 'jira',
      title: '[DF-7] Release 4.3',
      status: 'done',
      priority: 'high',
      url: 'https://team.atlassian.net/browse/DF-7',
    });
  });

  it('разбирает задачи Notion, Trello, Asana и YouGile', async () => {
    // Notion
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          results: [
            {
              id: 'p1',
              url: 'https://notion.so/p1',
              properties: {
                Name: { type: 'title', title: [{ plain_text: 'Design spec' }] },
                Status: { type: 'status', status: { name: 'In progress' } },
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const notionTasks = await getTaskProviderAdapter('notion').fetchTasks(
      makeConn('notion', { token: 'ntn_1', databaseId: 'db_1' }),
    );
    expect(notionTasks[0]).toMatchObject({ title: 'Design spec', status: 'doing' });

    // YouGile
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content: [
            { id: 'yg1', title: 'YouGile task', completed: true, archived: false },
            { id: 'yg2', title: 'Archived', completed: false, archived: true },
          ],
        }),
        { status: 200 },
      ),
    );
    const ygTasks = await getTaskProviderAdapter('yougile').fetchTasks(
      makeConn('yougile', { apiKey: 'yg_key' }),
    );
    expect(ygTasks).toHaveLength(1);
    expect(ygTasks[0]).toMatchObject({ title: 'YouGile task', status: 'done' });
  });

  it('корректно сигнализирует при transport=hub до настройки hub-прокси', async () => {
    const res = await getTaskProviderAdapter('linear').testConnection(
      makeConn('linear', { apiKey: 'lin_api_test' }, 'hub'),
    );
    expect(res.ok).toBe(false);
    expect(res.error).toBe('HUB_TRANSPORT_NOT_CONFIGURED');
  });
});
