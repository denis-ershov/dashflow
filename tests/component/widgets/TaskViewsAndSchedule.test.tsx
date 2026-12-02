import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  AgendaDayTimeline,
  AgendaWeekGrid,
} from '@/widgets/built-in/AgendaWidget/AgendaScheduleView';
import { getAgendaDays, type AgendaEntry } from '@/widgets/built-in/AgendaWidget/agendaDays';
import { TaskViews } from '@/widgets/built-in/TodoWidget/TaskViews';
import type { TodoItem } from '@/widgets/built-in/TodoWidget/types';

const NOW = new Date(2026, 11, 2, 12, 0, 0).getTime();

const SAMPLE_TODOS: TodoItem[] = [
  {
    id: 't1',
    kind: 'task',
    text: 'Fix CI coverage',
    completed: false,
    status: 'todo',
    priority: 'high',
    dueAt: new Date(NOW - 86_400_000).toISOString(),
    source: 'local',
  },
  {
    id: 't2',
    kind: 'task',
    text: 'Linear ticket',
    completed: false,
    status: 'doing',
    priority: 'medium',
    dueAt: new Date(NOW + 3_600_000).toISOString(),
    source: 'linear',
    sourceLabel: 'Linear',
    url: 'https://linear.app/issue/1',
  },
  {
    id: 't3',
    kind: 'task',
    text: 'Shipped feature',
    completed: true,
    status: 'done',
    priority: 'low',
    source: 'local',
  },
];

describe('TaskViews & AgendaScheduleView', () => {
  it('TaskViews рендерит list, kanban, timeline и compact и вызывает обработчики', () => {
    const onToggle = vi.fn();
    const onChangeStatus = vi.fn();
    const onDelete = vi.fn();

    const { rerender } = render(
      <TaskViews
        todos={SAMPLE_TODOS}
        viewMode="list"
        density="comfortable"
        onToggle={onToggle}
        onChangeStatus={onChangeStatus}
        onDelete={onDelete}
      />,
    );
    expect(screen.getByText('Fix CI coverage')).toBeInTheDocument();
    expect(screen.getByText('Linear')).toBeInTheDocument();

    rerender(
      <TaskViews
        todos={SAMPLE_TODOS}
        viewMode="kanban"
        density="comfortable"
        onToggle={onToggle}
        onChangeStatus={onChangeStatus}
        onDelete={onDelete}
      />,
    );
    const doingButtons = screen.getAllByRole('button', { name: /В работе/i });
    fireEvent.click(doingButtons[0]!);
    expect(onChangeStatus).toHaveBeenCalledWith(SAMPLE_TODOS[0], 'doing');

    rerender(
      <TaskViews
        todos={SAMPLE_TODOS}
        viewMode="timeline"
        density="comfortable"
        onToggle={onToggle}
        onChangeStatus={onChangeStatus}
        onDelete={onDelete}
      />,
    );
    expect(screen.getByText(/Просрочено/i)).toBeInTheDocument();

    rerender(
      <TaskViews
        todos={SAMPLE_TODOS}
        viewMode="compact"
        density="compact"
        onToggle={onToggle}
        onChangeStatus={onChangeStatus}
        onDelete={onDelete}
      />,
    );
    expect(screen.getByText('Shipped feature')).toBeInTheDocument();
  });

  it('AgendaDayTimeline и AgendaWeekGrid отображают события и задачи', () => {
    const day = getAgendaDays(NOW, false)[0]!;
    const weekDays = getAgendaDays(NOW, true);
    const entries: AgendaEntry[] = [
      {
        id: 'e1',
        title: 'All-day conference',
        start: day.start,
        end: day.end,
        allDay: true,
      },
      {
        id: 'e2',
        title: 'Standup meeting',
        start: day.start + 10 * 3_600_000,
        end: day.start + 11 * 3_600_000,
        allDay: false,
      },
      {
        id: 'e3',
        title: 'Release deadline',
        start: day.start + 15 * 3_600_000,
        end: day.start + 15 * 3_600_000,
        allDay: false,
        task: true,
      },
    ];

    const { unmount } = render(<AgendaDayTimeline day={day} entries={entries} nowMs={NOW} />);
    expect(screen.getByText('All-day conference')).toBeInTheDocument();
    expect(screen.getByText('Standup meeting')).toBeInTheDocument();
    expect(screen.getByText('Release deadline')).toBeInTheDocument();
    unmount();

    render(<AgendaWeekGrid days={weekDays} entries={entries} todayStart={day.start} />);
    expect(screen.getByText('Standup meeting')).toBeInTheDocument();
  });
});
