import type { RssItem, RssSortMode } from './types';

export const RSS_SORT_MODES: readonly RssSortMode[] = [
  'newest',
  'trending',
  'popular',
  'mixed',
  'unread-first',
  'oldest',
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
 * Рейтинг «Горячее» (Trending) с временным затуханием по модели Hacker News / Reddit.
 * Если лента не отдаёт явные голоса, используется позиция статьи в родной ленте (feedRank),
 * чтобы главные материалы разных источников перемешивались, а не выстраивались блоками.
 */
export function computeTrendingScore(item: RssItem, nowMs = Date.now(), fallbackRank = 0): number {
  const popularity = computePopularityScore(item);
  const ts = item.timestamp || 0;
  const ageHours = ts > 0 ? Math.max(0, (nowMs - ts) / 3_600_000) : 24;
  if (popularity > 0) {
    return (popularity + 1) / Math.pow(ageHours + 2, 1.5);
  }
  const rank = item.feedRank ?? fallbackRank;
  // Мягкое затухание по возрасту + вес позиции в топе источника: #1 каждого фида держится выше #2 других фидов,
  // но не перебивает статьи с реальными голосами/просмотрами
  const rankWeight = 1 / (rank + 1);
  return rankWeight / Math.pow(ageHours + 6, 0.5);
}

/** Вычисляет локальный ранг каждой статьи внутри её источника (работает и со старым кешем без feedRank) */
function computeEffectiveRanks(items: readonly RssItem[]): Map<string, number> {
  const counters = new Map<string, number>();
  const ranks = new Map<string, number>();
  const byNewest = [...items].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  for (const item of byNewest) {
    const key = item.feedId || item.feedName || 'default';
    const nextRank = counters.get(key) ?? 0;
    ranks.set(item.id, item.feedRank ?? nextRank);
    counters.set(key, nextRank + 1);
  }
  return ranks;
}

/** Поочерёдное (round-robin) перемешивание статей из всех источников */
function interleaveBySource(items: readonly RssItem[]): RssItem[] {
  const buckets = new Map<string, RssItem[]>();
  const byNewest = [...items].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  for (const item of byNewest) {
    const key = item.feedId || item.feedName || 'default';
    const list = buckets.get(key) ?? [];
    list.push(item);
    buckets.set(key, list);
  }
  const queues = [...buckets.values()];
  const result: RssItem[] = [];
  let index = 0;
  while (result.length < byNewest.length) {
    let added = false;
    for (const queue of queues) {
      const next = queue[index];
      if (next) {
        result.push(next);
        added = true;
      }
    }
    if (!added) break;
    index++;
  }
  return result;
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

    case 'mixed':
      return interleaveBySource(copy);

    case 'popular': {
      const ranks = computeEffectiveRanks(copy);
      return copy.sort((a, b) => {
        const popA = computePopularityScore(a);
        const popB = computePopularityScore(b);
        if (popA !== popB) return popB - popA;
        // Если у обеих статей нет явных голосов — поднимаем топовые (#0, #1...) из каждого источника
        const rankDiff = (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0);
        return rankDiff !== 0 ? rankDiff : byNewest(a, b);
      });
    }

    case 'trending': {
      const ranks = computeEffectiveRanks(copy);
      return copy.sort((a, b) => {
        const scoreA = computeTrendingScore(a, nowMs, ranks.get(a.id) ?? 0);
        const scoreB = computeTrendingScore(b, nowMs, ranks.get(b.id) ?? 0);
        const diff = scoreB - scoreA;
        return diff !== 0 ? diff : byNewest(a, b);
      });
    }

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
