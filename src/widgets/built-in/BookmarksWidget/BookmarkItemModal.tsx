import React, { useEffect, useRef, useState } from 'react';
import { Folder, Globe, Image as ImageIcon, Smile, Trash2, Type, Upload, Wand2 } from 'lucide-react';
import { useTranslation } from '@/core/i18n';
import { displayHost, isSafeHttpUrl } from '@/core/network';
import { cn } from '@/ui/lib/cn';
import { Modal } from '@/ui/overlays';
import { Button } from '@/ui/primitives';
import { getBookmarkFallbackGradient } from './bookmarkStyles';
import type { BookmarkIconMode, BookmarkOpenBehavior } from './types';

export interface BookmarkModalDraft {
  id?: string;
  title: string;
  url: string;
  isFolder?: boolean;
  iconMode: BookmarkIconMode;
  icon: string;
  iconBg: string;
  note: string;
  openBehavior: BookmarkOpenBehavior;
}

const EMOJI_PRESETS = [
  '🚀',
  '🔥',
  '⚡',
  '💻',
  '🎮',
  '🎬',
  '🎵',
  '📚',
  '💼',
  '🛒',
  '☁️',
  '🛠️',
  '🤖',
  '📰',
  '⭐',
  '🔒',
] as const;

const BG_SWATCHES = [
  '',
  '#141A23',
  '#F0A830',
  '#3B82F6',
  '#6366F1',
  '#10B981',
  '#EF4444',
  '#8B5CF6',
  '#06B6D4',
] as const;

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ICON_RESIZE_PX = 128;

export function isSafeIconSrc(raw?: string): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  if (/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 200_000;
  }
  return isSafeHttpUrl(trimmed);
}

/** Определяет контрастный цвет текста поверх выбранного hex-фона */
function isDarkHex(hex: string): boolean {
  const m = hex.match(/^#([0-9a-f]{6})$/i);
  if (!m?.[1]) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 < 150;
}

/**
 * Единый рендерер визуальной иконки закладки (используется и на плитке, и в живом превью модалки).
 */
export const BookmarkIconVisual: React.FC<{
  title?: string;
  url?: string;
  isFolder?: boolean;
  favIconUrl?: string;
  iconMode?: BookmarkIconMode;
  icon?: string;
  iconBg?: string;
  imgClass?: string;
}> = ({ title, url, isFolder, favIconUrl, iconMode = 'auto', icon, iconBg, imgClass }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [url, favIconUrl, icon, iconMode]);

  if (isFolder) {
    return <Folder className="w-5 h-5 text-warning fill-warning/20 shrink-0" />;
  }

  if (iconMode === 'emoji' && icon?.trim()) {
    return (
      <span className="text-xl leading-none select-none" aria-hidden="true">
        {icon.trim().slice(0, 4)}
      </span>
    );
  }

  if (iconMode === 'letter') {
    const letters = (
      icon?.trim() ||
      title?.trim() ||
      url?.replace(/^https?:\/\/(www\.)?/, '') ||
      'W'
    )
      .slice(0, 2)
      .toUpperCase();
    if (iconBg) {
      return (
        <span
          className={cn(
            'font-bold text-sm tracking-tight select-none',
            isDarkHex(iconBg) ? 'text-white' : 'text-canvas',
          )}
        >
          {letters}
        </span>
      );
    }
    const gradientClass = getBookmarkFallbackGradient(title || url || 'W');
    return (
      <div
        className={cn(
          'w-full h-full bg-linear-to-br flex items-center justify-center font-bold text-sm select-none',
          gradientClass,
        )}
      >
        {letters}
      </div>
    );
  }

  let resolvedSrc = '';
  if (iconMode === 'url' && isSafeIconSrc(icon)) {
    resolvedSrc = icon!.trim();
  } else if (favIconUrl) {
    resolvedSrc = favIconUrl;
  } else if (url) {
    try {
      const hostname = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname;
      if (hostname.includes('.')) {
        resolvedSrc = `https://www.google.com/s2/favicons?domain=${hostname}&sz=128`;
      }
    } catch {
      resolvedSrc = '';
    }
  }

  if (!resolvedSrc || imgError) {
    const letter = (title || url?.replace(/^https?:\/\/(www\.)?/, '') || 'W')
      .charAt(0)
      .toUpperCase();
    const gradientClass = getBookmarkFallbackGradient(title || url || 'W');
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
      src={resolvedSrc}
      alt=""
      className={cn('object-contain shrink-0', imgClass)}
      onError={() => setImgError(true)}
      loading="lazy"
    />
  );
};

async function fileToCompactDataUrl(file: File): Promise<string | null> {
  if (file.size > MAX_UPLOAD_BYTES) return null;
  const rawUrl = await new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
  if (!rawUrl) return null;
  // SVG сохраняем напрямую, если компактный
  if (file.type === 'image/svg+xml' && rawUrl.length <= 120_000) return rawUrl;

  // Растровые картинки ужимаем до 128×128 для экономии chrome.storage.local
  return new Promise<string | null>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, ICON_RESIZE_PX / Math.max(img.width, img.height, 1));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(null);
    img.src = rawUrl;
  });
}

function suggestTitleFromUrl(rawUrl: string): string {
  const host = displayHost(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
  const main = host.replace(/^www\./i, '').split('.')[0] ?? '';
  if (!main) return '';
  return main.charAt(0).toUpperCase() + main.slice(1);
}

interface BookmarkItemModalProps {
  isOpen: boolean;
  folderSource: 'chrome' | 'custom';
  initial: BookmarkModalDraft;
  onClose: () => void;
  onSave: (draft: BookmarkModalDraft) => Promise<void> | void;
  onDelete?: (id: string) => void;
}

export const BookmarkItemModal: React.FC<BookmarkItemModalProps> = ({
  isOpen,
  folderSource,
  initial,
  onClose,
  onSave,
  onDelete,
}) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<BookmarkModalDraft>(initial);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setDraft(initial);
      setError(null);
    }
  }, [isOpen, initial]);

  const isEditing = Boolean(draft.id);
  const supportsCustomIcon = folderSource === 'custom' && !draft.isFolder;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompactDataUrl(file);
    if (!dataUrl) {
      setError(t('bookmarks.modal.uploadError'));
      return;
    }
    setError(null);
    setDraft((prev) => ({ ...prev, iconMode: 'url', icon: dataUrl }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draft.title.trim();
    if (!title) {
      setError(t('bookmarks.modal.titleRequired'));
      return;
    }
    if (!draft.isFolder) {
      const rawUrl = draft.url.trim();
      const withScheme = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      if (!rawUrl || !isSafeHttpUrl(withScheme)) {
        setError(t('bookmarks.modal.invalidUrl'));
        return;
      }
    }
    setError(null);
    void onSave({ ...draft, title, url: draft.url.trim() });
  };

  const previewHost = draft.url.trim()
    ? displayHost(/^https?:\/\//i.test(draft.url.trim()) ? draft.url.trim() : `https://${draft.url.trim()}`)
    : '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? t('bookmarks.editItem') : t('bookmarks.addItem')}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Живое превью плитки */}
        <div className="flex items-center gap-3 p-3 rounded-md bg-canvas/70 border border-line">
          <div
            className="w-12 h-12 rounded-md border border-line flex items-center justify-center overflow-hidden shrink-0 shadow-1"
            style={{
              backgroundColor: draft.iconBg || 'rgba(255, 255, 255, 0.95)',
            }}
          >
            <BookmarkIconVisual
              title={draft.title || t('bookmarks.bookmark')}
              url={draft.url}
              isFolder={draft.isFolder}
              iconMode={supportsCustomIcon ? draft.iconMode : 'auto'}
              icon={supportsCustomIcon ? draft.icon : undefined}
              iconBg={supportsCustomIcon ? draft.iconBg : undefined}
              imgClass="w-7 h-7"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-fg truncate">
              {draft.title.trim() || t('bookmarks.titlePlaceholder')}
            </div>
            <div className="text-xs text-fg-muted truncate">
              {draft.isFolder
                ? t('bookmarks.folder')
                : previewHost || 'https://example.com'}
            </div>
            {draft.note.trim() && (
              <div className="text-2xs text-fg-dim truncate">{draft.note.trim()}</div>
            )}
          </div>
        </div>

        {/* Тип элемента (только для Chrome при создании) */}
        {folderSource === 'chrome' && !isEditing && (
          <div className="flex items-center gap-3 text-xs text-fg">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bookmark-type"
                checked={!draft.isFolder}
                onChange={() => setDraft((prev) => ({ ...prev, isFolder: false }))}
              />
              <span>{t('bookmarks.link')}</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="bookmark-type"
                checked={Boolean(draft.isFolder)}
                onChange={() => setDraft((prev) => ({ ...prev, isFolder: true }))}
              />
              <span>{t('bookmarks.folder')}</span>
            </label>
          </div>
        )}

        {/* Основные поля: URL + Название */}
        <div className="flex flex-col gap-3">
          {!draft.isFolder && (
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-fg-muted">URL</span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="URL (https://...)"
                  aria-label="URL"
                  value={draft.url}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    setDraft((prev) => ({ ...prev, url: nextUrl }));
                    setError(null);
                  }}
                  className="flex-1 bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  required
                />
                {draft.url.trim() && !draft.title.trim() && (
                  <button
                    type="button"
                    title={t('bookmarks.modal.autoTitle')}
                    aria-label={t('bookmarks.modal.autoTitle')}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        title: suggestTitleFromUrl(prev.url) || prev.title,
                      }))
                    }
                    className="flex items-center justify-center w-9 h-9 rounded-sm bg-surface border border-line text-fg-muted hover:text-primary hover:border-primary cursor-pointer shrink-0"
                  >
                    <Wand2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </label>
          )}

          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-fg-muted">
              {t('bookmarks.titlePlaceholder')}
            </span>
            <input
              type="text"
              placeholder={t('bookmarks.titlePlaceholder')}
              aria-label={t('bookmarks.titlePlaceholder')}
              value={draft.title}
              onChange={(e) => {
                setDraft((prev) => ({ ...prev, title: e.target.value }));
                setError(null);
              }}
              className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              autoFocus
              required
            />
          </label>
        </div>

        {/* Кастомизация иконки и настроек (для пользовательских папок) */}
        {supportsCustomIcon && (
          <div className="flex flex-col gap-3 pt-2 border-t border-line">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-fg-muted">
                {t('bookmarks.modal.iconSection')}
              </span>

              {/* Переключатель режима иконки */}
              <div
                role="group"
                aria-label={t('bookmarks.modal.iconSection')}
                className="grid grid-cols-4 gap-1 p-1 rounded-sm bg-canvas border border-line"
              >
                {(
                  [
                    { id: 'auto', icon: Globe },
                    { id: 'url', icon: ImageIcon },
                    { id: 'emoji', icon: Smile },
                    { id: 'letter', icon: Type },
                  ] as const
                ).map(({ id, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, iconMode: id }))}
                    className={cn(
                      'flex items-center justify-center gap-1 py-1 px-2 rounded-xs text-xs font-medium transition-colors cursor-pointer',
                      draft.iconMode === id
                        ? 'bg-primary text-primary-fg'
                        : 'text-fg-muted hover:text-fg hover:bg-surface-hover',
                    )}
                  >
                    <Icon aria-hidden="true" className="w-3 h-3 shrink-0" />
                    <span className="truncate">{t(`bookmarks.modal.iconModes.${id}`)}</span>
                  </button>
                ))}
              </div>

              {/* Поле для выбранного режима иконки */}
              {draft.iconMode === 'url' && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draft.icon.startsWith('data:') ? '' : draft.icon}
                    onChange={(e) => setDraft((prev) => ({ ...prev, icon: e.target.value }))}
                    placeholder={
                      draft.icon.startsWith('data:')
                        ? t('bookmarks.modal.fileUploaded')
                        : 'https://example.com/icon.png'
                    }
                    className="flex-1 bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
                    className="hidden"
                    onChange={(e) => void handleFileUpload(e)}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    icon={<Upload className="w-4 h-4" />}
                  >
                    {t('bookmarks.modal.uploadFile')}
                  </Button>
                </div>
              )}

              {draft.iconMode === 'emoji' && (
                <div className="flex flex-col gap-2">
                  <input
                    type="text"
                    value={draft.icon}
                    onChange={(e) => setDraft((prev) => ({ ...prev, icon: e.target.value }))}
                    placeholder={t('bookmarks.modal.emojiPlaceholder')}
                    maxLength={4}
                    className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  />
                  <div className="grid grid-cols-8 gap-1">
                    {EMOJI_PRESETS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setDraft((prev) => ({ ...prev, icon: emoji }))}
                        className={cn(
                          'h-8 rounded-xs border text-sm flex items-center justify-center cursor-pointer transition-colors',
                          draft.icon === emoji
                            ? 'bg-primary/20 border-primary'
                            : 'bg-canvas border-line hover:border-line-hover',
                        )}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {draft.iconMode === 'letter' && (
                <input
                  type="text"
                  value={draft.icon}
                  onChange={(e) => setDraft((prev) => ({ ...prev, icon: e.target.value }))}
                  placeholder={t('bookmarks.modal.letterPlaceholder')}
                  maxLength={2}
                  className="w-full bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                />
              )}
            </div>

            {/* Цвет подложки иконки */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-fg-muted">
                {t('bookmarks.modal.iconBg')}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {BG_SWATCHES.map((hex) => (
                  <button
                    key={hex || 'default'}
                    type="button"
                    title={hex || t('bookmarks.modal.defaultBg')}
                    aria-label={hex || t('bookmarks.modal.defaultBg')}
                    onClick={() => setDraft((prev) => ({ ...prev, iconBg: hex }))}
                    className={cn(
                      'w-6 h-6 rounded-sm border transition-transform cursor-pointer',
                      draft.iconBg === hex
                        ? 'ring-2 ring-primary ring-offset-1 ring-offset-surface border-primary scale-105'
                        : 'border-line hover:scale-105',
                    )}
                    style={{
                      backgroundColor: hex || 'rgba(255, 255, 255, 0.95)',
                    }}
                  />
                ))}
                <label
                  className="flex items-center gap-1 px-2 h-6 rounded-sm border border-line bg-canvas text-2xs text-fg-muted cursor-pointer hover:border-line-hover"
                  title={t('bookmarks.modal.customColor')}
                >
                  <input
                    type="color"
                    value={draft.iconBg || '#141A23'}
                    onChange={(e) => setDraft((prev) => ({ ...prev, iconBg: e.target.value }))}
                    className="w-4 h-4 bg-transparent border-0 p-0 cursor-pointer"
                  />
                  <span>{t('bookmarks.modal.customColor')}</span>
                </label>
              </div>
            </div>

            {/* Поведение открытия и заметка */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-fg-muted">
                  {t('bookmarks.modal.openBehavior')}
                </span>
                <select
                  value={draft.openBehavior}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      openBehavior: e.target.value as BookmarkOpenBehavior,
                    }))
                  }
                  className="bg-canvas text-xs text-fg border border-line rounded-sm px-2 py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <option value="inherit">{t('bookmarks.modal.openModes.inherit')}</option>
                  <option value="new-tab">{t('bookmarks.modal.openModes.new-tab')}</option>
                  <option value="same-tab">{t('bookmarks.modal.openModes.same-tab')}</option>
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-fg-muted">
                  {t('bookmarks.modal.note')}
                </span>
                <input
                  type="text"
                  value={draft.note}
                  onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder={t('bookmarks.modal.notePlaceholder')}
                  maxLength={140}
                  className="bg-canvas text-xs text-fg border border-line rounded-sm px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                />
              </label>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}

        {/* Кнопки действий */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-line">
          {isEditing && onDelete && draft.id ? (
            <Button
              size="sm"
              variant="ghost"
              type="button"
              onClick={() => {
                onDelete(draft.id!);
                onClose();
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
            <Button size="sm" variant="ghost" type="button" onClick={onClose}>
              {t('bookmarks.cancel')}
            </Button>
            <Button size="sm" variant="primary" type="submit">
              {isEditing ? t('bookmarks.save') : t('bookmarks.create')}
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
