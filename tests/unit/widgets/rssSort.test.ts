import { describe, expect, it } from 'vitest';
import { parseFeedXml } from '@/core/feeds/parser';
import {
  computePopularityScore,
  computeTrendingScore,
  formatCompactMetric,
  sortRssItems,
} from '@/widgets/built-in/RssWidget/rssSort';
import type { RssFeedConfig, RssItem } from '@/widgets/built-in/RssWidget/types';

const feed: RssFeedConfig = { id: 'f1', name: 'Test', url: 'https://example.com/rss.xml' };

const NOW = 1_700_000_000_000;
const HOUR = 3_600_000;

const sampleItems: RssItem[] = [
  {
    id: 'a',
    title: 'Old viral',
    link: 'https://example.com/a',
    timestamp: NOW - 48 * HOUR,
    feedName: 'Beta',
    score: 500,
    commentsCount: 120,
    views: 50_000,
  },
  {
    id: 'b',
    title: 'Fresh quiet',
    link: 'https://example.com/b',
    timestamp: NOW - 1 * HOUR,
    feedName: 'Alpha',
  },
  {
    id: 'c',
    title: 'Fresh hot',
    link: 'https://example.com/c',
    timestamp: NOW - 2 * HOUR,
    feedName: 'Gamma',
    score: 180,
    commentsCount: 40,
  },
];

describe('rssSort', () => {
  it('сортирует по времени (newest / oldest)', () => {
    expect(sortRssItems(sampleItems, 'newest', new Set(), NOW).map((i) => i.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
    expect(sortRssItems(sampleItems, 'oldest', new Set(), NOW).map((i) => i.id)).toEqual([
      'a',
      'c',
      'b',
    ]);
  });

  it('сортирует по популярности (голоса/комментарии/просмотры)', () => {
    expect(computePopularityScore(sampleItems[0]!)).toBeGreaterThan(
      computePopularityScore(sampleItems[2]!),
    );
    expect(sortRssItems(sampleItems, 'popular', new Set(), NOW).map((i) => i.id)).toEqual([
      'a',
      'c',
      'b',
    ]);
  });

  it('сортирует по тренду (свежая популярная выше старой вирусной)', () => {
    expect(computeTrendingScore(sampleItems[2]!, NOW)).toBeGreaterThan(
      computeTrendingScore(sampleItems[0]!, NOW),
    );
    expect(sortRssItems(sampleItems, 'trending', new Set(), NOW).map((i) => i.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('поднимает непрочитанные вверх в режиме unread-first', () => {
    const read = new Set(['b']);
    expect(sortRssItems(sampleItems, 'unread-first', read, NOW).map((i) => i.id)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('сортирует по источнику (source)', () => {
    expect(sortRssItems(sampleItems, 'source', new Set(), NOW).map((i) => i.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
  });

  it('форматирует компактные метрики', () => {
    expect(formatCompactMetric(42)).toBe('42');
    expect(formatCompactMetric(1_250)).toBe('1.3K');
    expect(formatCompactMetric(2_000_000)).toBe('2M');
  });

  it('извлекает score, views и commentsCount из RSS/Atom XML', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:slash="http://purl.org/rss/1.0/modules/slash/">
        <channel>
          <title>HN Mirror</title>
          <item>
            <title>Big Launch</title>
            <link>https://example.com/1</link>
            <pubDate>Mon, 01 Jan 2026 10:00:00 GMT</pubDate>
            <slash:comments>87</slash:comments>
            <media:community>
              <media:statistics views="12400" />
              <media:starRating count="315" average="4.9" />
            </media:community>
          </item>
          <item>
            <title>HN Text Fallback</title>
            <link>https://example.com/2</link>
            <pubDate>Mon, 01 Jan 2026 09:00:00 GMT</pubDate>
            <description><![CDATA[<p>Points: 210</p><p>Comments: 54</p>]]></description>
          </item>
        </channel>
      </rss>`;

    const items = parseFeedXml(xml, feed, 10);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ score: 315, views: 12400, commentsCount: 87, feedRank: 0 });
    expect(items[1]).toMatchObject({ score: 210, commentsCount: 54, feedRank: 1 });
  });

  it('перемешивает источники в mixed, popular и trending даже без явных голосов в XML', () => {
    const noVotes: RssItem[] = [
      {
        id: 'd1',
        title: 'DEV 1',
        link: 'https://dev.to/1',
        feedId: 'dev',
        feedName: 'DEV',
        timestamp: NOW - 0.5 * HOUR,
      },
      {
        id: 'd2',
        title: 'DEV 2',
        link: 'https://dev.to/2',
        feedId: 'dev',
        feedName: 'DEV',
        timestamp: NOW - 0.6 * HOUR,
      },
      {
        id: 'h1',
        title: 'HN 1',
        link: 'https://hn/1',
        feedId: 'hn',
        feedName: 'HN',
        timestamp: NOW - 4 * HOUR,
      },
      {
        id: 'h2',
        title: 'HN 2',
        link: 'https://hn/2',
        feedId: 'hn',
        feedName: 'HN',
        timestamp: NOW - 5 * HOUR,
      },
      {
        id: 't1',
        title: 'TC 1',
        link: 'https://tc/1',
        feedId: 'tc',
        feedName: 'TC',
        timestamp: NOW - 10 * HOUR,
      },
    ];

    expect(sortRssItems(noVotes, 'mixed', new Set(), NOW).map((i) => i.id)).toEqual([
      'd1',
      'h1',
      't1',
      'd2',
      'h2',
    ]);
    expect(
      sortRssItems(noVotes, 'popular', new Set(), NOW)
        .slice(0, 3)
        .map((i) => i.id),
    ).toEqual(['d1', 'h1', 't1']);
    // В trending #1 из HN (4ч) выше, чем #2 из DEV (36мин)
    const trendingIds = sortRssItems(noVotes, 'trending', new Set(), NOW).map((i) => i.id);
    expect(trendingIds.indexOf('h1')).toBeLessThan(trendingIds.indexOf('d2'));
  });
});
