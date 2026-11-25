import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from '@/core/i18n';
import {
  useBrowserPermissions,
  type OptionalApiPermission,
} from '@/core/permissions/browserPermissions';
import {
  Folder,
  Search,
  Plus,
  Trash2,
  Bookmark as BookmarkIcon,
  RotateCcw,
  Layers,
  Save,
  ChevronDown,
  FolderTree,
  ListFilter,
  SlidersHorizontal,
  Check,
  LayoutGrid,
  Square,
  List,
  Circle,
  Columns2,
  ArrowLeft,
  X,
  ExternalLink,
  ShieldCheck,
  Pencil,
} from 'lucide-react';
import { useWidgetHeaderSlot, type WidgetProps } from '@/core/widget';
import { Modal } from '@/ui/overlays';
import { SingleBookmarkTile } from './SingleBookmarkTile';
import {
  useChromeBookmarksStore,
  type BookmarkNode,
  extractBookmarkFolders,
  flattenBookmarkNodes,
} from './ChromeBookmarksSync';
import { Button, Badge } from '@/ui/primitives';
import { EmptyState } from '@/ui/feedback';
import { cn } from '@/ui/lib/cn';
import type {
  BookmarkSettings,
  RecentlyClosedItem,
  OpenChromeTab,
  CustomBookmarkLink,
  BookmarkTileShape,
} from './types';
import {
  getBookmarkTileClasses,
  getBookmarkGridClass,
  getBookmarkFallbackGradient,
} from './bookmarkStyles';
import { runLogged } from '@/core/observability';
import { isSafeHttpUrl, displayHost } from '@/core/network';
import { onActivationKey } from '@/ui/lib/activation';

/**
 * Вспомогательный компонент фавикона с красивым градиентным фолбэком
 */
const BookmarkFavicon: React.FC<{
  title?: string;
  url?: string;
  isFolder?: boolean;
  favIconUrl?: string;
  imgClass?: string;
}> = ({ title, url, isFolder, favIconUrl, imgClass }) => {
  const [imgError, setImgError] = useState(false);

  if (isFolder) {
    return <Folder className="w-5 h-5 text-warning fill-warning/20 shrink-0" />;
  }

  const getFaviconUrl = (targetUrl?: string) => {
    if (favIconUrl) return favIconUrl;
    if (!targetUrl) return '';
    try {
      const hostname = new URL(targetUrl).hostname;
      return `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`;
    } catch {
      return '';
    }
  };

  const finalFavicon = getFaviconUrl(url);
  const letter = (title || url?.replace(/^https?:\/\/(www\.)?/, '') || 'W')
    .charAt(0)
    .toUpperCase();
  const gradientClass = getBookmarkFallbackGradient(title || url || 'W');

  if (!finalFavicon || imgError) {
    return (
      <div
        className={cn(
          'w-full h-full bg-linear-to-br flex items-center justify-center font-bold text-xs shadow-inner select-none',
          gradientClass,
        )}
      >
        {letter}
      </div>
    );
  }

  return (
    <img
      src={finalFavicon}
      alt=""
      className={cn('object-contain shrink-0', imgClass)}
      onError={() => setImgError(true)}
      loading="lazy"
    />
  );
};

export const BookmarksWidget: React.FC<WidgetProps<BookmarkSettings>> = ({
  instanceId,
  settings,
  onUpdateSettings,
}) => {
  const mode = settings?.mode || 'folder';
  const initialFolderId = settings?.selectedFolderId || 'all';
  const folderSource = settings?.folderSource || 'chrome';
  const showSearch = settings?.showSearch !== false;

  // Визуальные настройки
  const [viewMode, setViewMode] = useState<'tiles' | 'list'>(settings?.viewMode || 'tiles');
  const [tileShape, setTileShape] = useState<BookmarkTileShape>(
    settings?.tileShape || 'rectangle-horizontal',
  );
  const { t } = useTranslation();
  const tileSize = settings?.tileSize || 'medium';
  const cardStyle = settings?.cardStyle || 'glass';
  const borderRadius = settings?.borderRadius || 'md';
  const hoverEffect = settings?.hoverEffect || 'scale';
  const iconSize = settings?.iconSize || 'medium';
  const columns = settings?.columns || 'auto';
  const showTitle = settings?.showTitle !== false;
  const showUrl = settings?.showUrl !== false;
  const showIcon = settings?.showIcon !== false;
  const openInNewTab = settings?.openInNewTab !== false;

  const [structureMode, setStructureMode] = useState<'tree' | 'flatten'>(
    settings?.structureMode || 'tree',
  );

  const [activeSubTab, setActiveSubTab] = useState<'bookmarks' | 'openTabs' | 'recent'>(
    settings?.activeTab || 'bookmarks',
  );

  const [recentlyClosed, setRecentlyClosed] = useState<RecentlyClosedItem[]>([]);
  const [openTabs, setOpenTabs] = useState<OpenChromeTab[]>([]);
  const [customLinks, setCustomLinks] = useState<CustomBookmarkLink[]>(settings?.customLinks || []);
  useEffect(() => {
    if (settings?.customLinks) {
      setCustomLinks(settings.customLinks);
    }
  }, [settings?.customLinks]);

  const updateCustomLinks = (updater: (prev: CustomBookmarkLink[]) => CustomBookmarkLink[]) => {
    setCustomLinks((prev) => {
      const next = updater(prev);
      onUpdateSettings?.({ customLinks: next });
      return next;
    });
  };

  const { tree, loadTree, createBookmark, deleteBookmark, renameBookmark, moveBookmark, createFolder } =
    useChromeBookmarksStore();

  // Необязательные права браузера под активную вкладку виджета
  const requiredPermissions = useMemo<OptionalApiPermission[]>(() => {
    if (activeSubTab === 'openTabs') return ['tabs'];
    if (activeSubTab === 'recent') return ['sessions', 'tabs'];
    return folderSource === 'chrome' ? ['bookmarks'] : [];
  }, [activeSubTab, folderSource]);
  const { granted: hasAccess, request: requestAccess } = useBrowserPermissions({
    permissions: requiredPermissions,
  });
  const permissionCopy =
    activeSubTab === 'openTabs'
      ? { title: t('bookmarks.permission.tabsTitle'), desc: t('bookmarks.permission.tabsDesc') }
      : activeSubTab === 'recent'
        ? { title: t('bookmarks.permission.recentTitle'), desc: t('bookmarks.permission.recentDesc') }
        : {
            title: t('bookmarks.permission.bookmarksTitle'),
            desc: t('bookmarks.permission.bookmarksDesc'),
          };

  const headerActionsSlot = useWidgetHeaderSlot();
  const [currentFolderId, setCurrentFolderId] = useState<string>(initialFolderId);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [editingItem, setEditingItem] = useState<{
    id: string;
    title: string;
    url?: string;
    isFolder?: boolean;
  } | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isStyleMenuOpen, setIsStyleMenuOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [isFolderType, setIsFolderType] = useState(false);
  const [isFolderMenuOpen, setIsFolderMenuOpen] = useState(false);

  const folderMenuRef = useRef<HTMLDivElement>(null);
  const styleMenuRef = useRef<HTMLDivElement>(null);

  // Закрытие выпадающих меню при клике снаружи
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (folderMenuRef.current && !folderMenuRef.current.contains(e.target as Node)) {
        setIsFolderMenuOpen(false);
      }
      if (styleMenuRef.current && !styleMenuRef.current.contains(e.target as Node)) {
        setIsStyleMenuOpen(false);
      }
    };
    if (isFolderMenuOpen || isStyleMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isFolderMenuOpen, isStyleMenuOpen]);

  useEffect(() => {
    if (folderSource === 'chrome' && hasAccess) {
      loadTree();
    }
  }, [folderSource, loadTree, hasAccess]);

  useEffect(() => {
    setCurrentFolderId(settings?.selectedFolderId || 'all');
  }, [settings?.selectedFolderId]);

  useEffect(() => {
    if (settings?.structureMode) {
      setStructureMode(settings.structureMode);
    }
  }, [settings?.structureMode]);

  useEffect(() => {
    if (settings?.tileShape) {
      setTileShape(settings.tileShape);
    }
  }, [settings?.tileShape]);

  useEffect(() => {
    if (settings?.viewMode) {
      setViewMode(settings.viewMode);
    }
  }, [settings?.viewMode]);

  useEffect(() => {
    if (settings?.activeTab) {
      setActiveSubTab(settings.activeTab);
    }
  }, [settings?.activeTab]);

  // Загрузка открытых вкладок браузера
  const loadOpenTabs = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs.query({}, (tabs) => {
        if (!tabs) return;
        setOpenTabs(
          tabs.map((tab) => ({
            id: tab.id || 0,
            title: tab.title || tab.url || t('bookmarks.tab'),
            url: tab.url || '',
            favIconUrl: tab.favIconUrl,
            active: Boolean(tab.active),
          })),
        );
      });
    }
  };

  // Загрузка недавно закрытых вкладок
  const loadRecentlyClosed = () => {
    if (typeof chrome !== 'undefined' && chrome.sessions?.getRecentlyClosed) {
      chrome.sessions.getRecentlyClosed({ maxResults: 20 }, (sessions) => {
        if (!sessions) return;
        const items: RecentlyClosedItem[] = [];
        sessions.forEach((s, idx) => {
          if (s.tab) {
            items.push({
              id: s.tab.sessionId || String(idx),
              sessionId: s.tab.sessionId || '',
              title: s.tab.title || s.tab.url || t('bookmarks.tab'),
              url: s.tab.url || '',
              lastModified: s.lastModified || Date.now(),
            });
          } else if (s.window && s.window.tabs) {
            s.window.tabs.forEach((tab, tIdx) => {
              items.push({
                id: tab.sessionId || `${idx}-${tIdx}`,
                sessionId: tab.sessionId || '',
                title: tab.title || tab.url || t('bookmarks.tab'),
                url: tab.url || '',
                lastModified: s.lastModified || Date.now(),
              });
            });
          }
        });
        setRecentlyClosed(items);
      });
    }
  };

  // Загрузчики пересоздаются на каждом рендере, а перезагружать списки нужно только
  // при смене вкладки виджета или выдаче прав — поэтому они вызываются через ref
  const loadersRef = useRef({ loadOpenTabs, loadRecentlyClosed });
  loadersRef.current = { loadOpenTabs, loadRecentlyClosed };

  useEffect(() => {
    if (!hasAccess) return;
    if (activeSubTab === 'openTabs') loadersRef.current.loadOpenTabs();
    if (activeSubTab === 'recent') loadersRef.current.loadRecentlyClosed();
  }, [activeSubTab, hasAccess]);

  // Если режим Одиночный сайт — рендерим SingleBookmarkTile
  if (mode === 'single') {
    return <SingleBookmarkTile instanceId={instanceId} settings={settings} />;
  }

  // Извлечение всех папок
  const allAvailableFolders = extractBookmarkFolders(tree);

  // Рекурсивный поиск папки по ID
  const findFolderById = (nodes: BookmarkNode[], id: string): BookmarkNode | null => {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.children) {
        const found = findFolderById(node.children, id);
        if (found) return found;
      }
    }
    return null;
  };

  // Получение элементов в зависимости от текущей папки и режима структуры
  const getRawItems = (): (BookmarkNode & { folderName?: string })[] => {
    if (folderSource === 'custom') {
      return customLinks.map((l) => ({
        id: l.id,
        title: l.title,
        url: l.url,
      }));
    }

    if (currentFolderId === 'all') {
      if (structureMode === 'flatten') {
        return flattenBookmarkNodes(tree);
      }
      return tree;
    }

    const folder = findFolderById(tree, currentFolderId);
    if (!folder) {
      return structureMode === 'flatten' ? flattenBookmarkNodes(tree) : tree;
    }

    if (structureMode === 'flatten') {
      return flattenBookmarkNodes(folder.children || [], folder.title);
    }

    return folder.children || [];
  };

  const rawItems = getRawItems();
  const currentSelectedFolder = allAvailableFolders.find((f) => f.id === currentFolderId);

  // Фильтрация поиска закладок
  const items = rawItems.filter(
    (item) =>
      item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.url && item.url.toLowerCase().includes(searchQuery.toLowerCase())),
  );

  const filteredOpenTabs = openTabs.filter(
    (t) =>
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.url.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const filteredRecent = recentlyClosed.filter(
    (r) =>
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.url.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  /** Добавляет https:// к адресу без схемы; null, если результат не http(s)-ссылка */
  const normalizeHttpUrl = (raw: string): string | null => {
    const trimmed = raw.trim();
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return isSafeHttpUrl(withScheme) ? withScheme : null;
  };

  const openAddModal = () => {
    setEditingItem(null);
    setNewTitle('');
    setNewUrl('');
    setIsFolderType(false);
    setIsAddingItem(true);
  };

  const openEditModal = (item: { id: string; title: string; url?: string; children?: unknown }) => {
    const isFolder = Boolean(item.children);
    setEditingItem({ id: item.id, title: item.title, url: item.url, isFolder });
    setNewTitle(item.title);
    setNewUrl(item.url || '');
    setIsFolderType(isFolder);
    setIsAddingItem(true);
  };

  const closeItemModal = () => {
    setIsAddingItem(false);
    setEditingItem(null);
    setNewTitle('');
    setNewUrl('');
    setIsFolderType(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const targetFolderId = currentFolderId === 'all' ? (tree[0]?.id || '1') : currentFolderId;

    if (editingItem) {
      if (folderSource === 'chrome') {
        const formattedUrl = !editingItem.isFolder && newUrl.trim() ? normalizeHttpUrl(newUrl) : undefined;
        if (!editingItem.isFolder && !formattedUrl) return;
        await renameBookmark(editingItem.id, newTitle.trim(), formattedUrl ?? undefined);
      } else {
        const formattedUrl = normalizeHttpUrl(newUrl);
        if (!formattedUrl) return;
        updateCustomLinks((prev) =>
          prev.map((link) =>
            link.id === editingItem.id
              ? { ...link, title: newTitle.trim(), url: formattedUrl }
              : link,
          ),
        );
      }
      closeItemModal();
      return;
    }

    if (folderSource === 'chrome') {
      if (isFolderType) {
        await createFolder(targetFolderId, newTitle.trim());
      } else if (newUrl.trim()) {
        const formattedUrl = normalizeHttpUrl(newUrl);
        if (!formattedUrl) return;
        await createBookmark(targetFolderId, newTitle.trim(), formattedUrl);
      }
    } else {
      const formattedUrl = normalizeHttpUrl(newUrl);
      if (!formattedUrl) return;
      const newLink: CustomBookmarkLink = {
        id: `link-${Date.now()}`,
        title: newTitle.trim(),
        url: formattedUrl,
      };
      updateCustomLinks((prev) => [...prev, newLink]);
    }

    closeItemModal();
  };

  const reorderItem = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    if (folderSource === 'custom') {
      updateCustomLinks((prev) => {
        const fromIdx = prev.findIndex((l) => l.id === sourceId);
        const toIdx = prev.findIndex((l) => l.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const copy = [...prev];
        const [moved] = copy.splice(fromIdx, 1);
        if (!moved) return prev;
        copy.splice(toIdx, 0, moved);
        return copy;
      });
    } else {
      const targetIdx = items.findIndex((i) => i.id === targetId);
      if (targetIdx !== -1) {
        const targetParent = currentFolderId === 'all' ? undefined : currentFolderId;
        runLogged(moveBookmark(sourceId, targetIdx, targetParent), 'storage', {
          widget: 'bookmarks',
        });
      }
    }
  };

  // Колбэк-форма API: в Firefox MV2 пространство chrome.* промисов не возвращает
  const restoreTab = (item: RecentlyClosedItem) => {
    if (item.sessionId && typeof chrome !== 'undefined' && chrome.sessions?.restore) {
      chrome.sessions.restore(item.sessionId, () => undefined);
    } else if (item.url) {
      window.open(item.url, '_blank', 'noopener,noreferrer');
    }
  };

  const switchToOpenTab = (tabId: number) => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.update) {
      chrome.tabs.update(tabId, { active: true }, () => undefined);
    }
  };

  const removeItem = (id: string) => {
    if (folderSource === 'chrome') {
      runLogged(deleteBookmark(id), 'storage', { widget: 'bookmarks' });
    } else {
      updateCustomLinks((prev) => prev.filter((l) => l.id !== id));
    }
  };

  const openUrlInBackgroundTab = (url: string) => {
    if (!isSafeHttpUrl(url)) return;
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      chrome.tabs.create({ url, active: false }, () => undefined);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleItemClick = (
    item: { id: string; title?: string; url?: string; children?: unknown },
    e?: React.MouseEvent,
  ) => {
    if (isEditMode) {
      openEditModal({
        id: item.id,
        title: item.title || '',
        url: item.url,
        children: item.children,
      });
      return;
    }
    if (item.children && structureMode === 'tree') {
      setCurrentFolderId(item.id);
    } else if (item.url) {
      if (e && (e.ctrlKey || e.metaKey)) {
        openUrlInBackgroundTab(item.url);
      } else if (openInNewTab) {
        window.open(item.url, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = item.url;
      }
    }
  };

  const handleItemAuxClick = (
    item: { id: string; url?: string; children?: unknown },
    e: React.MouseEvent,
  ) => {
    if (e.button !== 1 || !item.url) return;
    e.preventDefault();
    openUrlInBackgroundTab(item.url);
  };

  const preventMiddleMouseAutoScroll = (e: React.MouseEvent) => {
    if (e.button === 1) {
      e.preventDefault();
    }
  };

  // Сохранить все открытые вкладки в текущую папку
  const saveAllOpenTabsToFolder = () => {
    const targetFolderId = currentFolderId === 'all' ? (tree[0]?.id || '1') : currentFolderId;

    const saveTabs = async (tabs: chrome.tabs.Tab[]) => {
        for (const tab of tabs) {
          if (tab.url && tab.title && !tab.url.startsWith('chrome://')) {
            if (folderSource === 'chrome') {
              await createBookmark(targetFolderId, tab.title, tab.url);
            } else {
              updateCustomLinks((prev) => [
                ...prev,
                {
                  id: `tab-${Date.now()}-${tab.id}`,
                  title: tab.title || t('bookmarks.tab'),
                  url: tab.url || '',
                },
              ]);
            }
          }
        }
        setIsAddingItem(false);
    };

    if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
      chrome.tabs.query({}, (tabs) => {
        if (tabs) runLogged(saveTabs(tabs), 'storage', { widget: 'bookmarks' });
      });
    }
  };

  // Вычисление классов плиток и сетки
  const tileClasses = getBookmarkTileClasses({
    tileShape,
    tileSize,
    cardStyle,
    borderRadius,
    hoverEffect,
    iconSize,
    columns,
  });

  const gridClass = getBookmarkGridClass(columns, tileShape);
  const isSpeedDialShape = tileShape === 'square' || tileShape === 'circle';
  const showToolbar =
    mode === 'folder-tabs' ||
    folderSource !== 'custom' ||
    isAddingItem ||
    showSearch ||
    Boolean(searchQuery);

  return (
    <div className="relative flex flex-col h-full gap-2">
      {/* === ВЕРХНИЙ ТУЛБАР: НАВИГАЦИЯ, ВКЛАДКИ И ИНСТРУМЕНТЫ === */}
      {showToolbar && (
      <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap sm:flex-nowrap">
        {/* Левая часть: переключатель вкладок (folder-tabs) или умный хлебный крошек (folder) */}
        {mode === 'folder-tabs' ? (
          <div className="flex items-center gap-1 bg-surface p-1 rounded-xl border border-line">
            <button
              type="button"
              onClick={() => setActiveSubTab('bookmarks')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer',
                activeSubTab === 'bookmarks'
                  ? 'bg-primary text-primary-fg shadow-1'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <BookmarkIcon className="w-3.5 h-3.5" />
              <span>{t('bookmarks.tabs.bookmarks')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('openTabs')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer',
                activeSubTab === 'openTabs'
                  ? 'bg-primary text-primary-fg shadow-1'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{t('bookmarks.tabs.openTabs')}</span>
              {openTabs.length > 0 && (
                <Badge variant="secondary">
                  {openTabs.length}
                </Badge>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSubTab('recent')}
              className={cn(
                'px-2.5 py-1 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer',
                activeSubTab === 'recent'
                  ? 'bg-primary text-primary-fg shadow-1'
                  : 'text-fg-muted hover:text-fg',
              )}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t('bookmarks.tabs.recent')}</span>
            </button>
          </div>
        ) : (
          /* Интегрированная навигация по папкам */
          <div className="flex items-center gap-1.5 min-w-0" ref={folderMenuRef}>
            {structureMode === 'tree' && currentFolderId !== 'all' && (
              <button
                type="button"
                onClick={() => {
                  setCurrentFolderId('all');
                  onUpdateSettings?.({ selectedFolderId: 'all' });
                }}
                className="p-1.5 rounded-xl bg-surface hover:bg-surface-hover border border-line text-primary hover:text-primary-hover transition-colors cursor-pointer shrink-0"
                title={t('bookmarks.backToFolders')}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setIsFolderMenuOpen(!isFolderMenuOpen)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-surface hover:bg-surface-hover border border-line text-xs font-semibold text-fg transition-colors cursor-pointer max-w-50"
              >
                <Folder className="w-3.5 h-3.5 text-warning shrink-0" />
                <span className="truncate">
                  {currentFolderId === 'all'
                    ? t('bookmarks.allFolders')
                    : currentSelectedFolder?.title || t('bookmarks.folder')}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-fg-muted shrink-0 ml-0.5" />
              </button>

              {isFolderMenuOpen && (
                <div className="absolute top-full left-0 mt-1 w-64 max-h-60 overflow-y-auto bg-surface border border-line shadow-3 rounded-xl p-1.5 z-50 backdrop-blur-xl space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId('all');
                      setIsFolderMenuOpen(false);
                      onUpdateSettings?.({ selectedFolderId: 'all' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 truncate cursor-pointer',
                      currentFolderId === 'all'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <Folder className="w-4 h-4 text-warning shrink-0" />
                    <span className="truncate">{t('bookmarks.allFoldersOption')}</span>
                  </button>

                  {allAvailableFolders.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setCurrentFolderId(f.id);
                        setIsFolderMenuOpen(false);
                        onUpdateSettings?.({ selectedFolderId: f.id });
                      }}
                      className={cn(
                        'w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium transition-colors flex items-center gap-2 truncate cursor-pointer',
                        currentFolderId === f.id
                          ? 'bg-primary text-primary-fg font-semibold'
                          : 'hover:bg-surface-hover text-fg',
                      )}
                    >
                      <Folder className="w-4 h-4 text-warning shrink-0" />
                      <span className="truncate">{f.path}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Правая панель инструментов: Поиск, Форма плиток, Дерево/Список, Правка, Добавить */}
        <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
          {/* Поиск с кнопкой очистки */}
          {showSearch && (
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-fg-muted absolute left-2 pointer-events-none" />
              <input
                type="text"
                placeholder={t('bookmarks.search')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-surface text-xs placeholder:text-fg-muted border border-line rounded-lg pl-7 pr-6 py-1 w-32 sm:w-40 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 text-fg-muted hover:text-fg p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {/* Быстрое переключение формы и вида закладок */}
          {activeSubTab === 'bookmarks' && (
            <div className="relative" ref={styleMenuRef}>
              <button
                type="button"
                onClick={() => setIsStyleMenuOpen(!isStyleMenuOpen)}
                title={t('bookmarks.appearance')}
                className={cn(
                  'p-1.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-center gap-1',
                  isStyleMenuOpen
                    ? 'bg-primary text-primary-fg border-primary shadow-1'
                    : 'bg-surface hover:bg-surface-hover border-line text-fg',
                )}
              >
                {viewMode === 'list' ? (
                  <List className="w-3.5 h-3.5" />
                ) : tileShape === 'square' ? (
                  <Square className="w-3.5 h-3.5" />
                ) : tileShape === 'circle' ? (
                  <Circle className="w-3.5 h-3.5" />
                ) : tileShape === 'pill' ? (
                  <Columns2 className="w-3.5 h-3.5" />
                ) : (
                  <LayoutGrid className="w-3.5 h-3.5" />
                )}
              </button>

              {/* Меню быстрых пресетов формы закладок */}
              {isStyleMenuOpen && (
                <div className="absolute right-0 top-full mt-1 w-48 bg-surface border border-line shadow-3 rounded-xl p-1.5 z-50 backdrop-blur-xl space-y-1 text-xs">
                  <div className="px-2 py-1 text-2xs font-bold text-fg-muted uppercase tracking-wider">
                    {t('bookmarks.viewTitle')}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('tiles');
                      setTileShape('rectangle-horizontal');
                      setIsStyleMenuOpen(false);
                      onUpdateSettings?.({ viewMode: 'tiles', tileShape: 'rectangle-horizontal' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors cursor-pointer',
                      viewMode === 'tiles' && tileShape === 'rectangle-horizontal'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <LayoutGrid className="w-3.5 h-3.5" /> {t('bookmarks.views.cards')}
                    </span>
                    {viewMode === 'tiles' && tileShape === 'rectangle-horizontal' && (
                      <Check className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('tiles');
                      setTileShape('square');
                      setIsStyleMenuOpen(false);
                      onUpdateSettings?.({ viewMode: 'tiles', tileShape: 'square' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors cursor-pointer',
                      viewMode === 'tiles' && tileShape === 'square'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Square className="w-3.5 h-3.5" /> {t('bookmarks.views.squares')}
                    </span>
                    {viewMode === 'tiles' && tileShape === 'square' && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('tiles');
                      setTileShape('rectangle-vertical');
                      setIsStyleMenuOpen(false);
                      onUpdateSettings?.({ viewMode: 'tiles', tileShape: 'rectangle-vertical' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors cursor-pointer',
                      viewMode === 'tiles' && tileShape === 'rectangle-vertical'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Columns2 className="w-3.5 h-3.5" /> {t('bookmarks.views.posters')}
                    </span>
                    {viewMode === 'tiles' && tileShape === 'rectangle-vertical' && (
                      <Check className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('tiles');
                      setTileShape('circle');
                      setIsStyleMenuOpen(false);
                      onUpdateSettings?.({ viewMode: 'tiles', tileShape: 'circle' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors cursor-pointer',
                      viewMode === 'tiles' && tileShape === 'circle'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Circle className="w-3.5 h-3.5" /> {t('bookmarks.views.circles')}
                    </span>
                    {viewMode === 'tiles' && tileShape === 'circle' && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('tiles');
                      setTileShape('pill');
                      setIsStyleMenuOpen(false);
                      onUpdateSettings?.({ viewMode: 'tiles', tileShape: 'pill' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors cursor-pointer',
                      viewMode === 'tiles' && tileShape === 'pill'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Columns2 className="w-3.5 h-3.5" /> {t('bookmarks.views.pills')}
                    </span>
                    {viewMode === 'tiles' && tileShape === 'pill' && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setViewMode('list');
                      setIsStyleMenuOpen(false);
                      onUpdateSettings?.({ viewMode: 'list' });
                    }}
                    className={cn(
                      'w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between transition-colors cursor-pointer',
                      viewMode === 'list'
                        ? 'bg-primary text-primary-fg font-semibold'
                        : 'hover:bg-surface-hover text-fg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <List className="w-3.5 h-3.5" /> {t('bookmarks.views.list')}
                    </span>
                    {viewMode === 'list' && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Структура / Плоский список */}
          {activeSubTab === 'bookmarks' && (
            <div className="flex items-center gap-0.5 bg-surface p-0.5 rounded-lg border border-line">
              <button
                type="button"
                onClick={() => {
                  setStructureMode('tree');
                  onUpdateSettings?.({ structureMode: 'tree' });
                }}
                title={t('bookmarks.treeHint')}
                className={cn(
                  'p-1.5 rounded-md text-xs transition-colors cursor-pointer',
                  structureMode === 'tree'
                    ? 'bg-primary text-primary-fg'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                <FolderTree className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setStructureMode('flatten');
                  onUpdateSettings?.({ structureMode: 'flatten' });
                }}
                title={t('bookmarks.flatHint')}
                className={cn(
                  'p-1.5 rounded-md text-xs transition-colors cursor-pointer',
                  structureMode === 'flatten'
                    ? 'bg-primary text-primary-fg'
                    : 'text-fg-muted hover:text-fg',
                )}
              >
                <ListFilter className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Режим правки */}
          {activeSubTab === 'bookmarks' && (
            <button
              type="button"
              onClick={() => setIsEditMode(!isEditMode)}
              title={isEditMode ? t('bookmarks.finishEditing') : t('bookmarks.edit')}
              className={cn(
                'p-1.5 rounded-lg border text-xs transition-colors cursor-pointer flex items-center gap-1',
                isEditMode
                  ? 'bg-warning/20 border-warning text-warning'
                  : 'bg-surface hover:bg-surface-hover border-line text-fg-muted hover:text-fg',
              )}
            >
              {isEditMode ? <Check className="w-3.5 h-3.5" /> : <SlidersHorizontal className="w-3.5 h-3.5" />}
            </button>
          )}

          {mode === 'folder-tabs' && activeSubTab === 'openTabs' && (
            <Button
              size="sm"
              variant="secondary"
              aria-label={t('bookmarks.saveTabs')}
              onClick={saveAllOpenTabsToFolder}
              icon={<Save className="w-4 h-4" />}
            />
          )}

          {activeSubTab === 'bookmarks' && (
            <Button
              size="sm"
              variant="primary"
              aria-label={t('bookmarks.addItem')}
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4" />}
            />
          )}
        </div>
      </div>
      )}

      {/* Кнопки правки и добавления закладки в шапке виджета (не перекрывают тайлы) */}
      {!showToolbar &&
        activeSubTab === 'bookmarks' &&
        (headerActionsSlot ? (
          createPortal(
            <>
              <button
                type="button"
                aria-label={isEditMode ? t('bookmarks.finishEditing') : t('bookmarks.edit')}
                aria-pressed={isEditMode}
                title={isEditMode ? t('bookmarks.finishEditing') : t('bookmarks.edit')}
                onClick={() => setIsEditMode((prev) => !prev)}
                className={cn(
                  "flex items-center justify-center w-8 h-8 rounded-sm transition-colors cursor-pointer relative before:absolute before:-inset-2 before:content-['']",
                  isEditMode
                    ? 'text-primary bg-surface-hover'
                    : 'text-fg-muted hover:text-fg hover:bg-surface-hover',
                )}
              >
                {isEditMode ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
              </button>
              <button
                type="button"
                aria-label={t('bookmarks.addItem')}
                title={t('bookmarks.addItem')}
                onClick={openAddModal}
                className={cn(
                  "flex items-center justify-center w-8 h-8 rounded-sm transition-colors cursor-pointer relative before:absolute before:-inset-2 before:content-['']",
                  isAddingItem
                    ? 'text-primary bg-surface-hover'
                    : 'text-fg-muted hover:text-primary hover:bg-surface-hover',
                )}
              >
                <Plus className="w-4 h-4" />
              </button>
            </>,
            headerActionsSlot,
          )
        ) : (
          <div className="absolute bottom-1 right-1 z-10 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              aria-label={isEditMode ? t('bookmarks.finishEditing') : t('bookmarks.edit')}
              onClick={() => setIsEditMode((prev) => !prev)}
              className="flex items-center justify-center w-8 h-8 rounded-sm border border-line bg-surface/90 text-fg-muted hover:text-fg hover:border-line-hover cursor-pointer"
            >
              {isEditMode ? <Check className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
            </button>
            <button
              type="button"
              aria-label={t('bookmarks.addItem')}
              onClick={openAddModal}
              className="flex items-center justify-center w-8 h-8 rounded-sm border border-line bg-surface/90 text-fg-muted hover:text-primary hover:border-primary cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        ))}

      {/* Модальное окно добавления и редактирования закладки */}
      <Modal
        isOpen={activeSubTab === 'bookmarks' && isAddingItem}
        onClose={closeItemModal}
        title={editingItem ? t('bookmarks.editItem') : t('bookmarks.addItem')}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => runLogged(handleCreate(e), 'storage', { widget: 'bookmarks' })}
          className="flex flex-col gap-3"
        >
          {folderSource === 'chrome' && !editingItem && (
            <div className="flex items-center gap-3 text-xs text-fg">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="type"
                  checked={!isFolderType}
                  onChange={() => setIsFolderType(false)}
                  className="text-primary"
                />
                <span>{t('bookmarks.link')}</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="type"
                  checked={isFolderType}
                  onChange={() => setIsFolderType(true)}
                  className="text-primary"
                />
                <span>{t('bookmarks.folder')}</span>
              </label>
            </div>
          )}

          <input
            type="text"
            placeholder={t('bookmarks.titlePlaceholder')}
            aria-label={t('bookmarks.titlePlaceholder')}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            autoFocus
            required
          />

          {!isFolderType && (
            <input
              type="text"
              placeholder="URL (https://...)"
              aria-label="URL"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              required
            />
          )}

          <div className="flex items-center justify-between gap-2 pt-2">
            {editingItem ? (
              <Button
                size="sm"
                variant="ghost"
                type="button"
                onClick={() => {
                  removeItem(editingItem.id);
                  closeItemModal();
                }}
                className="text-danger hover:bg-danger/10"
                icon={<Trash2 className="w-4 h-4" />}
              >
                {t('common.delete')}
              </Button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" type="button" onClick={closeItemModal}>
                {t('bookmarks.cancel')}
              </Button>
              <Button size="sm" variant="primary" type="submit">
                {editingItem ? t('bookmarks.save') : t('bookmarks.create')}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* === ОСНОВНОЙ КОНТЕНТ ЗАКЛАДОК И ВКЛАДОК === */}
      {hasAccess === false && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex">
          <EmptyState
            className="p-4 m-auto"
            icon={<ShieldCheck className="w-6 h-6" />}
            title={permissionCopy.title}
            description={permissionCopy.desc}
            action={{ label: t('bookmarks.permission.grant'), onClick: () => void requestAccess() }}
          />
        </div>
      )}

      {hasAccess !== false && activeSubTab === 'bookmarks' && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          {items.length === 0 ? (
            <EmptyState
              title={t('bookmarks.emptyTitle')}
              description={searchQuery ? t('bookmarks.nothingFound') : t('bookmarks.emptyFolder')}
            />
          ) : viewMode === 'tiles' ? (
            /* Универсальная плиточная сетка */
            <div className={gridClass}>
              {items.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  draggable={isEditMode}
                  onDragStart={(e) => {
                    if (!isEditMode) return;
                    setDraggedId(item.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (!isEditMode || !draggedId || draggedId === item.id) return;
                    e.preventDefault();
                    setDragOverId(item.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === item.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    if (!isEditMode || !draggedId) return;
                    e.preventDefault();
                    reorderItem(draggedId, item.id);
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onClick={(e) => handleItemClick(item, e)}
                  onMouseDown={preventMiddleMouseAutoScroll}
                  onAuxClick={(e) => handleItemAuxClick(item, e)}
                  onKeyDown={onActivationKey(() => handleItemClick(item))}
                  className={cn(
                    'relative',
                    tileClasses.containerClass,
                    isEditMode && 'cursor-grab',
                    dragOverId === item.id && 'ring-2 ring-primary/70 bg-surface-hover/80',
                    draggedId === item.id && 'opacity-50',
                  )}
                  title={`${item.title}${item.url ? `\n${item.url}` : ''}`}
                >
                  {/* Иконка / Фавикон */}
                  {showIcon && (
                    <div className={tileClasses.iconContainerClass}>
                      <BookmarkFavicon
                        title={item.title}
                        url={item.url}
                        isFolder={Boolean(item.children)}
                        imgClass={tileClasses.iconImgClass}
                      />

                      {/* Кнопки правки и удаления в Speed Dial режиме */}
                      {isEditMode && isSpeedDialShape && (
                        <>
                          <button
                            type="button"
                            aria-label={t('bookmarks.editItem')}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(item);
                            }}
                            className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-primary text-primary-fg flex items-center justify-center shadow-1 hover:scale-110 transition-transform cursor-pointer z-10"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={t('bookmarks.removeItem')}
                            onClick={(e) => {
                              e.stopPropagation();
                              removeItem(item.id);
                            }}
                            className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-danger text-white flex items-center justify-center shadow-1 hover:scale-110 transition-transform cursor-pointer z-10"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Текстовый блок (название / домен) */}
                  {(showTitle || showUrl) && (
                    <div
                      className={cn(
                        'min-w-0',
                        isSpeedDialShape
                          ? 'w-full text-center'
                          : 'flex-1 flex flex-col justify-center',
                      )}
                    >
                      {showTitle && (
                        <span className={tileClasses.titleClass}>
                          {item.title || item.url || t('bookmarks.bookmark')}
                        </span>
                      )}
                      {!isSpeedDialShape && showUrl && (
                        <span className={tileClasses.urlClass}>
                          {structureMode === 'flatten' && item.folderName
                            ? item.folderName
                            : item.children
                              ? t('bookmarks.folder')
                              : (item.url ? displayHost(item.url) : undefined)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Кнопки правки и удаления для обычных карточек */}
                  {isEditMode && !isSpeedDialShape && (
                    <div className="flex items-center gap-1 shrink-0 ml-1">
                      <button
                        type="button"
                        aria-label={t('bookmarks.editItem')}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(item);
                        }}
                        className="p-1 text-fg-muted hover:text-primary hover:bg-surface-hover rounded-sm transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('bookmarks.removeItem')}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeItem(item.id);
                        }}
                        className="p-1 text-danger hover:bg-danger/10 rounded-sm transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Иконка внешней ссылки при наведении для карточек */}
                  {!isEditMode && !isSpeedDialShape && item.url && (
                    <ExternalLink className="w-3.5 h-3.5 text-fg-muted opacity-0 group-hover/tile:opacity-100 transition-opacity shrink-0 ml-1" />
                  )}
                </div>
              ))}
            </div>
          ) : (
            /* Классический строчный список */
            <div className="flex flex-col gap-1.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  draggable={isEditMode}
                  onDragStart={(e) => {
                    if (!isEditMode) return;
                    setDraggedId(item.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => {
                    if (!isEditMode || !draggedId || draggedId === item.id) return;
                    e.preventDefault();
                    setDragOverId(item.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === item.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    if (!isEditMode || !draggedId) return;
                    e.preventDefault();
                    reorderItem(draggedId, item.id);
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onClick={(e) => handleItemClick(item, e)}
                  onMouseDown={preventMiddleMouseAutoScroll}
                  onAuxClick={(e) => handleItemAuxClick(item, e)}
                  onKeyDown={onActivationKey(() => handleItemClick(item))}
                  className={cn(
                    'group/tile flex items-center justify-between p-2 rounded-md bg-surface/70 hover:bg-surface border border-line hover:border-primary/50 transition-all duration-200 ease-out cursor-pointer select-none',
                    isEditMode && 'cursor-grab',
                    dragOverId === item.id && 'ring-2 ring-primary/70',
                    draggedId === item.id && 'opacity-50',
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface-hover flex items-center justify-center shrink-0 border border-line/40 overflow-hidden group-hover/tile:scale-105 transition-transform duration-200">
                      <BookmarkFavicon
                        title={item.title}
                        url={item.url}
                        isFolder={Boolean(item.children)}
                        imgClass="w-4 h-4"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-fg truncate block group-hover/tile:text-primary transition-colors duration-200">
                        {item.title}
                      </span>
                      <span className="text-2xs text-fg-muted truncate block">
                        {structureMode === 'flatten' && item.folderName
                          ? item.folderName
                          : item.children
                            ? t('bookmarks.folder')
                            : (item.url ? displayHost(item.url) : undefined)}
                      </span>
                    </div>
                  </div>

                  {isEditMode ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={t('bookmarks.editItem')}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(item);
                        }}
                        className="p-1 text-fg-muted hover:text-primary hover:bg-surface-hover rounded-sm transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={t('bookmarks.removeBookmark')}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeItem(item.id);
                        }}
                        className="p-1 text-danger hover:bg-danger/10 rounded-sm transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <ExternalLink className="w-3.5 h-3.5 text-fg-muted opacity-0 group-hover/tile:opacity-100 transition-opacity shrink-0" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Открытые вкладки браузера */}
      {hasAccess !== false && activeSubTab === 'openTabs' && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {filteredOpenTabs.length === 0 ? (
            <EmptyState
              title={t('bookmarks.noOpenTabs')}
              description={t('bookmarks.noOpenTabsHint')}
            />
          ) : viewMode === 'tiles' ? (
            <div className={gridClass}>
              {filteredOpenTabs.map((tab) => (
                <div
                  key={tab.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => switchToOpenTab(tab.id)}
                  onKeyDown={onActivationKey(() => switchToOpenTab(tab.id))}
                  className={cn('relative', tileClasses.containerClass)}
                  title={`${tab.title}\n${tab.url}`}
                >
                  {showIcon && (
                    <div className={tileClasses.iconContainerClass}>
                      <BookmarkFavicon
                        title={tab.title}
                        url={tab.url}
                        favIconUrl={tab.favIconUrl}
                        imgClass={tileClasses.iconImgClass}
                      />
                    </div>
                  )}
                  {(showTitle || showUrl) && (
                    <div
                      className={cn(
                        'min-w-0',
                        isSpeedDialShape
                          ? 'w-full text-center'
                          : 'flex-1 flex flex-col justify-center',
                      )}
                    >
                      {showTitle && <span className={tileClasses.titleClass}>{tab.title}</span>}
                      {!isSpeedDialShape && showUrl && (
                        <span className={tileClasses.urlClass}>{tab.url}</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {filteredOpenTabs.map((tab) => (
                <div
                  key={tab.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => switchToOpenTab(tab.id)}
                  onKeyDown={onActivationKey(() => switchToOpenTab(tab.id))}
                  className="group/tile flex items-center justify-between p-2.5 rounded-xl bg-surface/70 hover:bg-surface border border-line hover:border-primary/50 transition-all duration-200 ease-out cursor-pointer select-none hover:translate-x-0.5 hover:shadow-1"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface-hover flex items-center justify-center shrink-0 border border-line/40 overflow-hidden group-hover/tile:scale-105 transition-transform duration-200">
                      <BookmarkFavicon
                        title={tab.title}
                        url={tab.url}
                        favIconUrl={tab.favIconUrl}
                        imgClass="w-4 h-4"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-fg truncate block group-hover/tile:text-primary transition-colors duration-200">
                        {tab.title}
                      </span>
                      <span className="text-2xs text-fg-muted truncate block">{tab.url}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Недавно закрытые вкладки */}
      {hasAccess !== false && activeSubTab === 'recent' && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {filteredRecent.length === 0 ? (
            <EmptyState
              title={t('bookmarks.noRecent')}
              description={t('bookmarks.noRecentHint')}
            />
          ) : viewMode === 'tiles' ? (
            <div className={gridClass}>
              {filteredRecent.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => restoreTab(item)}
                  onKeyDown={onActivationKey(() => restoreTab(item))}
                  className={cn('relative', tileClasses.containerClass)}
                  title={`${item.title}\n${item.url}`}
                >
                  {showIcon && (
                    <div className={tileClasses.iconContainerClass}>
                      <BookmarkFavicon
                        title={item.title}
                        url={item.url}
                        imgClass={tileClasses.iconImgClass}
                      />
                    </div>
                  )}
                  {(showTitle || showUrl) && (
                    <div
                      className={cn(
                        'min-w-0',
                        isSpeedDialShape
                          ? 'w-full text-center'
                          : 'flex-1 flex flex-col justify-center',
                      )}
                    >
                      {showTitle && <span className={tileClasses.titleClass}>{item.title}</span>}
                      {!isSpeedDialShape && showUrl && (
                        <span className={tileClasses.urlClass}>{item.url}</span>
                      )}
                    </div>
                  )}
                  <button
                    type="button"
                    aria-label={t('bookmarks.restoreTab')}
                    onClick={(e) => {
                      e.stopPropagation();
                      restoreTab(item);
                    }}
                    className={cn(
                      'p-1 text-fg-muted hover:text-primary rounded-lg hover:bg-primary/10 transition-all cursor-pointer shrink-0',
                      isSpeedDialShape && 'absolute top-1 right-1 bg-surface/90 shadow-1',
                    )}
                    title={t('bookmarks.restoreTab')}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {filteredRecent.map((item) => (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => restoreTab(item)}
                  onKeyDown={onActivationKey(() => restoreTab(item))}
                  className="group/tile flex items-center justify-between p-2.5 rounded-xl bg-surface/70 hover:bg-surface border border-line hover:border-primary/50 transition-all duration-200 ease-out cursor-pointer select-none hover:translate-x-0.5 hover:shadow-1"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-surface-hover flex items-center justify-center shrink-0 border border-line/40 overflow-hidden group-hover/tile:scale-105 transition-transform duration-200">
                      <BookmarkFavicon title={item.title} url={item.url} imgClass="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-fg truncate block group-hover/tile:text-primary transition-colors duration-200">
                        {item.title}
                      </span>
                      <span className="text-2xs text-fg-muted truncate block">{item.url}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={t('bookmarks.restoreTab')}
                    onClick={(e) => {
                      e.stopPropagation();
                      restoreTab(item);
                    }}
                    className="p-1.5 text-fg-muted hover:text-primary rounded-lg hover:bg-primary/10 transition-all cursor-pointer shrink-0"
                    title={t('bookmarks.restoreTab')}
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
