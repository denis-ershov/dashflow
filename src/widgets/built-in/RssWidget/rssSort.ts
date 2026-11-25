import type { RssItem, RssSortMode } from './types';

export const RSS_SORT_MODES: readonly RssSortMode[] = [
  'newest',
  'oldest',
  'popular',
  'trending',
  'unread-first',
  'source',
] as const;

export function isRssSortMode(value: unknown): value is RssSortMode {
  return typeof value === 'string' && (RSS_SORT_MODES as readonly string[]).includes(value);
}

/**
 * Сводный индекс популярности статьи на основе голосов, комментариев и просмотров.
 * Возвращает 0, если источник не передал ни одной метрики вовлечённости.
 */
export function computePopularityScore(item: RssItem): number {
  const votes = Math.max(0, item.score ?? 0);
  const comments = Math.max(0, item.commentsCount ?? 0);
  const views = Math.max(0, item.views ?? 0);
  if (votes === 0 && comments === 0 && views === 0) return 0;
  return votes * 2 + comments * 3 + Math.log10(views + 1) * 10;
}

/**
 * Рейтинг «Горячее» (Trending) с временным затуханием по модели Hacker News / Reddit:
 * свежие популярные материалы поднимаются выше старых.
 */
export function computeTrendingScore(item: RssItem, nowMs = Date.now()): number {
  const popularity = computePopularityScore(item);
  const ts = item.timestamp || 0;
  const ageHours = ts > 0 ? Math.max(0, (nowMs - ts) / 3_600_000) : 72;
  const baseWeight = popularity > 0 ? popularity + 1 : item.thumbnail ? 1.2 : 1;
  return baseWeight / Math.pow(ageHours + 2, 1.5);
}

/**
 * Сортирует статьи RSS без мутации исходного массива.
 */
export function sortRssItems(
  items: readonly RssItem[],
  sortBy: RssSortMode,
  readIds: ReadonlySet<string>,
  nowMs = Date.now(),
): RssItem[] {
  const copy = [...items];
  const byNewest = (a: RssItem, b: RssItem) => (b.timestamp || 0) - (a.timestamp || 0);

  switch (sortBy) {
    case 'oldest':
      return copy.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    case 'popular':
      return copy.sort((a, b) => {
        const diff = computePopularityScore(b) - computePopularityScore(a);
        return diff !== 0 ? diff : byNewest(a, b);
      });

    case 'trending':
      return copy.sort((a, b) => {
        const diff = computeTrendingScore(b, nowMs) - computeTrendingScore(a, nowMs);
        return diff !== 0 ? diff : byNewest(a, b);
      });

    case 'unread-first':
      return copy.sort((a, b) => {
        const aUnread = readIds.has(a.id) ? 0 : 1;
        const bUnread = readIds.has(b.id) ? 0 : 1;
        if (bUnread !== aUnread) return bUnread - aUnread;
        return byNewest(a, b);
      });

    case 'source':
      return copy.sort((a, b) => {
        const cmp = (a.feedName || '').localeCompare(b.feedName || '', undefined, {
          sensitivity: 'base',
        });
        return cmp !== 0 ? cmp : byNewest(a, b);
      });

    case 'newest':
    default:
      return copy.sort(byNewest);
  }
}

/** Компактное форматирование счётчика (1200 -> 1.2K, 1500000 -> 1.5M) */
export function formatCompactMetric(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '0';
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  }
  if (value >= 1_000) {
    return `${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K`;
  }
  return String(Math.round(value));
}
