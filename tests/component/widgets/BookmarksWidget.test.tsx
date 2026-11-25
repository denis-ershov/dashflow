import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BookmarksWidget } from '@/widgets/built-in/BookmarksWidget/BookmarksWidget';
import { bookmarksManifest } from '@/widgets/built-in/BookmarksWidget/manifest';

describe('BookmarksWidget Component & Manifest', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('манифест должен содержать permissions bookmarks, surface=tiles и схему визуальных настроек', () => {
    expect(bookmarksManifest.id).toBe('bookmarks');
    expect(bookmarksManifest.surface).toBe('tiles');
    expect(bookmarksManifest.nameKey).toBe('widgets.bookmarks');
    expect(bookmarksManifest.permissions).toContain('bookmarks');

    const schemaKeys = bookmarksManifest.settingsSchema?.map((s) => s.key);
    expect(schemaKeys).toContain('tileShape');
    expect(schemaKeys).toContain('tileSize');
    expect(schemaKeys).toContain('cardStyle');
    expect(schemaKeys).toContain('borderRadius');
    expect(schemaKeys).toContain('columns');
  });

  it('должен отображать одиночную плитку при mode=single', () => {
    render(
      <BookmarksWidget
        instanceId="bm-1"
        settings={{
          mode: 'single',
          singleTitle: 'Мой проект',
          singleUrl: 'https://dashflow.dev',
          tileShape: 'square',
        }}
      />,
    );

    expect(screen.getByText('Мой проект')).toBeInTheDocument();
  });

  it('должен отображать список закладок папки при mode=folder', async () => {
    render(
      <BookmarksWidget
        instanceId="bm-1"
        settings={{
          mode: 'folder',
          selectedFolderId: '1',
          viewMode: 'tiles',
          tileShape: 'square',
          cardStyle: 'glass',
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('DashFlow GitHub')).toBeInTheDocument();
      expect(screen.getByText('React 19 Documentation')).toBeInTheDocument();
    });
  });

  it('должен поддерживать плоский список (structureMode=flatten) со сбором всех вложенных закладок', async () => {
    render(
      <BookmarksWidget
        instanceId="bm-flatten"
        settings={{
          mode: 'folder',
          selectedFolderId: '1',
          structureMode: 'flatten',
          viewMode: 'tiles',
        }}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('DashFlow GitHub')).toBeInTheDocument();
      expect(screen.getByText('Vite Guide')).toBeInTheDocument();
      expect(screen.getByText('MDN Web Docs')).toBeInTheDocument();
    });
  });

  it('должен отображать вкладки Закладки / Вкладки / Недавние при mode=folder-tabs', () => {
    render(
      <BookmarksWidget
        instanceId="bm-1"
        settings={{ mode: 'folder-tabs', activeTab: 'bookmarks' }}
      />,
    );

    expect(screen.getByRole('button', { name: /^Закладки$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Вкладки/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Недавние$/i })).toBeInTheDocument();
  });

  it('должен открывать закладку в новой вкладке при нажатии на колёсико мыши', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <BookmarksWidget
        instanceId="bm-middle"
        settings={{
          mode: 'folder',
          selectedFolderId: '1',
          viewMode: 'tiles',
          tileShape: 'square',
          openInNewTab: false,
        }}
      />,
    );

    const label = await screen.findByText('DashFlow GitHub');
    fireEvent(label, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }));

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy.mock.calls[0]?.[1]).toBe('_blank');
  });

  it('открывает модальное окно добавления, редактирует и удаляет кастомные закладки с сохранением', async () => {
    const onUpdateSettings = vi.fn();
    render(
      <BookmarksWidget
        instanceId="bm-custom"
        settings={{
          mode: 'folder',
          folderSource: 'custom',
          viewMode: 'tiles',
          tileShape: 'square',
          customLinks: [
            { id: 'l1', title: 'VK', url: 'https://vk.com' },
            { id: 'l2', title: 'Twitch', url: 'https://twitch.tv' },
          ],
        }}
        onUpdateSettings={onUpdateSettings}
      />,
    );

    // 1. Добавление через модальное окно
    fireEvent.click(screen.getByRole('button', { name: /Добавить закладку/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Название'), { target: { value: 'SteamDB' } });
    fireEvent.change(screen.getByPlaceholderText('URL (https://...)'), {
      target: { value: 'https://steamdb.info' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }));
    expect(screen.getByText('SteamDB')).toBeInTheDocument();
    expect(onUpdateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        customLinks: expect.arrayContaining([
          expect.objectContaining({ title: 'SteamDB', url: 'https://steamdb.info' }),
        ]),
      }),
    );

    // 2. Режим правки -> редактирование закладки в модальном окне
    fireEvent.click(screen.getByRole('button', { name: /Редактировать или удалить закладки/i }));
    fireEvent.click(screen.getByText('VK'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Название'), { target: { value: 'VKontakte' } });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(screen.getByText('VKontakte')).toBeInTheDocument();

    // 3. Удаление закладки
    const removeButtons = screen.getAllByRole('button', { name: /Удалить/i });
    fireEvent.click(removeButtons[0]!);
    expect(screen.queryByText('VKontakte')).not.toBeInTheDocument();
  });
});
