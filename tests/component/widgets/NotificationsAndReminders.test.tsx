import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsWidget } from '@/widgets/built-in/NotificationsWidget/NotificationsWidget';
import { RemindersWidget } from '@/widgets/built-in/RemindersWidget/RemindersWidget';
import { resetWorkspace } from '../../helpers/workspace';

describe('NotificationsWidget & RemindersWidget', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await resetWorkspace([]);
  });

  it('NotificationsWidget: добавляет демо-уведомление, фильтрует, отмечает прочитанным и сохраняет транспорт', async () => {
    render(<NotificationsWidget />);

    expect(screen.getByText(/Уведомлений нет/i)).toBeInTheDocument();

    // Демо-уведомление
    fireEvent.click(screen.getByRole('button', { name: /Добавить тестовое уведомление/i }));
    expect(screen.getByText(/OpenStream Nexus · Тестовое событие/i)).toBeInTheDocument();

    // Фильтр «Новые» и «Прочитать всё»
    fireEvent.click(screen.getByRole('button', { name: /Новые/i }));
    expect(screen.getByText(/OpenStream Nexus · Тестовое событие/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Отметить все прочитанными/i }));
    expect(screen.getByText(/Уведомлений нет/i)).toBeInTheDocument();

    // Фильтр «Все» и удаление
    fireEvent.click(screen.getByRole('button', { name: /^Все$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Удалить/i }));
    expect(screen.getByText(/Уведомлений нет/i)).toBeInTheDocument();

    // Настройка транспорта WebSocket (невалидный URL -> ошибка -> валидный URL -> сохранение)
    fireEvent.click(screen.getByRole('button', { name: /Подключение OpenStream Nexus/i }));
    fireEvent.change(screen.getByRole('combobox', { name: /Подключение OpenStream Nexus/i }), {
      target: { value: 'websocket' },
    });
    fireEvent.change(screen.getByPlaceholderText(/wss:\/\/nexus/i), {
      target: { value: 'invalid-url' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Сохранить/i }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/wss:\/\/nexus/i), {
      target: { value: 'wss://nexus.example.com/ws' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Сохранить/i }));
    await waitFor(() => {
      expect(screen.getByText(/Настроено/i)).toBeInTheDocument();
    });
  });

  it('RemindersWidget: создаёт напоминание, переключает вкладки и применяет пресет времени', async () => {
    render(<RemindersWidget />);

    fireEvent.click(screen.getByRole('button', { name: '+15m' }));
    fireEvent.click(screen.getByRole('button', { name: '+1h' }));
    fireEvent.click(screen.getByRole('button', { name: '+24h' }));

    const input = screen.getByPlaceholderText(/Новое напоминание/i);
    fireEvent.change(input, { target: { value: 'Позвонить врачу' } });
    fireEvent.click(screen.getByRole('button', { name: /Добавить напоминание/i }));

    await waitFor(() => {
      expect(screen.getByText('Позвонить врачу')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Просроченные/i }));
    fireEvent.click(screen.getByRole('button', { name: /Готовые/i }));
    fireEvent.click(screen.getByRole('button', { name: /Предстоящие/i }));
    expect(screen.getByText('Позвонить врачу')).toBeInTheDocument();
  });
});
