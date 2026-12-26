import { describe, expect, it } from 'vitest';
import {
  defaultReadingMetric,
  formatReadingSeconds,
  formatReadingShare,
  getAllTimeReadingBreakdown,
  getMarathonReadingBreakdown,
  getReadingBreakdown,
  hasMarathonBreakdown,
  hasReadingMetricData,
  parseReadingTimeToSeconds,
  type ReadingBreakdownCategory,
} from './readingBreakdown';

function category(
  breakdown: ReturnType<typeof getReadingBreakdown>,
  key: ReadingBreakdownCategory['key'],
): ReadingBreakdownCategory | undefined {
  return breakdown?.categories.find((entry) => entry.key === key);
}

describe('getMarathonReadingBreakdown', () => {
  it('aggregates known sources across readers without mapping rows to people', () => {
    const breakdown = getMarathonReadingBreakdown()!;
    expect(breakdown.username).toBe('Winter 2026');
    expect(breakdown.defaultMetric).toBe('time');
    expect(breakdown.totals).toEqual({
      time: 1032643,
      pages: 13993.5,
      characters: 679277,
      sources: 152,
    });
    expect(breakdown.reportedTotals).toEqual({
      time: 1119403,
      pages: 14008,
      characters: 454730,
      sources: 154,
    });
    expect(breakdown.notAccountedFor).toEqual({
      time: 86760,
      pages: 14.5,
      characters: -224547,
      sources: 2,
    });
    expect(breakdown.categories.map((category) => category.key)).toEqual([
      'manga_and_comics',
      'prose',
      'video_games_and_visual_novels',
      'others',
    ]);

    const manga = category(breakdown, 'manga_and_comics');
    expect(manga?.totals).toEqual({
      time: 526144,
      pages: 12117.5,
      characters: 75162,
      sources: 104,
    });
    expect(manga?.subcategories.map((subcategory) => subcategory.key)).toEqual([
      'manga',
      'webcomic',
    ]);

    const mangaTitles = manga?.subcategories[0].titles ?? [];
    expect(mangaTitles[0]).toMatchObject({
      titleJa: 'ひらやすみ',
      readerCount: 4,
      hiddenReaderCount: 3,
      volumeCount: 4,
      volumeLabels: ['1', '2', '4', '7'],
      metrics: { time: 39960, pages: 822, characters: 6004, sources: 5 },
      hiddenReaderMetrics: { time: 26340, pages: 662, characters: 6004, sources: 4 },
      hiddenReaderVolumeLabels: ['1', '2', '7'],
    });
    expect(mangaTitles[0].readers.map((reader) => reader.user)).toEqual(['Aitoru']);
    const assassinationClassroom = mangaTitles.find((title) => title.titleJa === '暗殺教室');
    expect(assassinationClassroom).toMatchObject({
      readerCount: 1,
      hiddenReaderCount: 0,
      volumeCount: 8,
      volumeLabels: ['9', '10', '11', '12', '13', '14', '15', '16'],
      metrics: { time: 38445, pages: 1369, characters: null, sources: 8 },
      hiddenReaderMetrics: { time: null, pages: null, characters: null, sources: null },
      hiddenReaderVolumeLabels: [],
    });
    expect(assassinationClassroom?.readers.map((reader) => reader.user)).toEqual(['KrokiSan']);
    const conan = mangaTitles.find((title) => title.titleJa === '名探偵コナン');
    expect(conan).toMatchObject({
      readerCount: 5,
      hiddenReaderCount: 4,
      volumeCount: 4,
      volumeLabels: ['2', '4', '27', '28'],
      metrics: { time: 30763, pages: 296, characters: null, sources: 5 },
      hiddenReaderMetrics: { time: 24043, pages: 296, characters: null, sources: 4 },
      hiddenReaderVolumeLabels: ['2', '27', '28'],
    });
    expect(conan?.readers.map((reader) => reader.user)).toEqual(['Roags']);

    const prose = category(breakdown, 'prose');
    expect(
      prose?.subcategories.find((subcategory) => subcategory.key === 'novel')?.titles[0],
    ).toMatchObject({
      titleJa: '魔道祖師',
      volumeCount: 1,
      volumeLabels: ['1'],
      metrics: { time: 50463, pages: null, characters: 129362, sources: 1 },
    });
    expect(
      prose?.subcategories
        .find((subcategory) => subcategory.key === 'childrens_novel')
        ?.titles.every((title) => !title.titleJa?.includes('likely')),
    ).toBe(true);

    const others = category(breakdown, 'others');
    expect(others?.subcategories.map((subcategory) => subcategory.key)).toEqual(['textbook']);
    expect(others?.totals).toEqual({
      time: 900,
      pages: 43,
      characters: 400,
      sources: 2,
    });

    const allTitles = breakdown.categories.flatMap((entry) =>
      entry.subcategories.flatMap((subcategory) => subcategory.titles),
    );
    expect(allTitles).toHaveLength(117);
    for (const title of allTitles) {
      const name = `${title.titleJa ?? ''} ${title.titleEn ?? ''}`.toLowerCase();
      expect(name).not.toContain('unknown');
      expect(name).not.toContain('likely');
      expect(name).not.toContain('reported story title');
      expect(name).not.toContain('exact publication unknown');
    }
  });
});

describe('parseReadingTimeToSeconds', () => {
  it('parses HH:MM:SS durations', () => {
    expect(parseReadingTimeToSeconds('02:04:00')).toBe(7440);
    expect(parseReadingTimeToSeconds('157:59:04')).toBe(568744);
  });

  it('rejects malformed durations', () => {
    expect(parseReadingTimeToSeconds(null)).toBeNull();
    expect(parseReadingTimeToSeconds('')).toBeNull();
    expect(parseReadingTimeToSeconds('2:30')).toBeNull();
    expect(parseReadingTimeToSeconds('01:75:00')).toBeNull();
    expect(parseReadingTimeToSeconds('01:00:99')).toBeNull();
  });
});

describe('formatReadingSeconds', () => {
  it('formats seconds and supports hour totals above 99 and signed residuals', () => {
    expect(formatReadingSeconds(7440)).toBe('02:04:00');
    expect(formatReadingSeconds(568744)).toBe('157:59:04');
    expect(formatReadingSeconds(0)).toBe('00:00:00');
    expect(formatReadingSeconds(-3120)).toBe('-00:52:00');
  });
});

describe('formatReadingShare', () => {
  it('formats percentages to one decimal place, allowing overshoots and negatives', () => {
    expect(formatReadingShare(0)).toBe('0.0%');
    expect(formatReadingShare(100)).toBe('100.0%');
    expect(formatReadingShare(49.59016393442623)).toBe('49.6%');
    expect(formatReadingShare(120.12)).toBe('120.1%');
    expect(formatReadingShare(-20.11834319526627)).toBe('-20.1%');
    expect(formatReadingShare(-0.01)).toBe('0.0%');
  });
});

describe('getReadingBreakdown', () => {
  it('splits prose into subcategories with time, pages, sources and titles', () => {
    const breakdown = getReadingBreakdown('Belerith');
    expect(breakdown).not.toBeNull();
    expect(breakdown?.totals).toEqual({
      time: 14640,
      pages: 143,
      characters: null,
      sources: 3,
    });
    expect(breakdown?.categories).toHaveLength(4);
    expect(breakdown?.defaultMetric).toBe('time');
    expect(hasReadingMetricData(breakdown!, 'time')).toBe(true);
    expect(hasReadingMetricData(breakdown!, 'pages')).toBe(true);
    expect(hasReadingMetricData(breakdown!, 'characters')).toBe(false);
    expect(hasReadingMetricData(breakdown!, 'sources')).toBe(true);

    const prose = category(breakdown, 'prose');
    expect(prose?.totals).toEqual({
      time: 14640,
      pages: 143,
      characters: null,
      sources: 3,
    });
    expect(prose?.subcategories.map((subcategory) => subcategory.key)).toEqual([
      'light_novel',
      'novel',
      'nonfiction',
    ]);
    expect(prose?.subcategories.map((subcategory) => subcategory.metrics.time)).toEqual([
      7260, 5760, 1620,
    ]);
    expect(prose?.subcategories.map((subcategory) => subcategory.metrics.pages)).toEqual([
      89, 42, 12,
    ]);
    expect(prose?.subcategories.map((subcategory) => subcategory.metrics.sources)).toEqual([
      1, 1, 1,
    ]);
    expect(
      prose?.subcategories.map((subcategory) => formatReadingShare(subcategory.shares.time ?? 0)),
    ).toEqual(['49.6%', '39.3%', '11.1%']);
    expect(
      prose?.subcategories.map((subcategory) => formatReadingShare(subcategory.shares.pages ?? 0)),
    ).toEqual(['62.2%', '29.4%', '8.4%']);

    const lightNovel = prose?.subcategories[0];
    expect(lightNovel?.titles).toHaveLength(1);
    expect(lightNovel?.titles[0]).toMatchObject({
      titleJa: '狼と香辛料',
      titleEn: 'Spice and Wolf XXIV Spring Log VII',
      volumeCount: 1,
      volumeLabels: ['24'],
      metrics: { time: 7260, pages: 89, characters: null, sources: 1 },
    });
    expect(lightNovel?.titles[0].volumes[0]).toMatchObject({
      id: '23',
      titleJa: '狼と香辛料 24',
      volume: {
        label: '24',
        labels: ['24'],
        numbers: [24],
        count: 1,
        raw: 'vol. 24 (Spring Log VII)',
      },
    });
  });

  it('keeps four explicit main categories, including zero totals for absent categories', () => {
    const breakdown = getReadingBreakdown('KrokiSan');
    expect(breakdown?.categories.map((entry) => entry.key)).toEqual([
      'manga_and_comics',
      'prose',
      'video_games_and_visual_novels',
      'others',
    ]);
    const manga = category(breakdown, 'manga_and_comics');
    expect(manga?.totals).toEqual({ time: 44735, pages: 1606, characters: null, sources: 10 });
    expect(manga?.subcategories).toHaveLength(1);
    expect(manga?.subcategories[0]).toMatchObject({
      key: 'manga',
      metrics: { time: 44735, pages: 1606, characters: null, sources: 10 },
    });
    const titles = manga?.subcategories[0].titles ?? [];
    expect(titles).toHaveLength(3);
    expect(titles[0]).toMatchObject({
      titleJa: '暗殺教室',
      volumeCount: 8,
      volumeLabels: ['9', '10', '11', '12', '13', '14', '15', '16'],
      metrics: { time: 38445, pages: 1369, characters: null, sources: 8 },
    });
    expect(titles[1]).toMatchObject({
      titleJa: '暁のヨナ',
      volumeCount: 1,
      volumeLabels: ['48'],
      metrics: { time: 6285, pages: 224, characters: null, sources: 1 },
    });
    expect(titles[2]).toMatchObject({
      titleJa: 'SPY×FAMILY',
      titleEn: 'SPY x FAMILY vol. 1',
      volumeCount: 1,
      volumeLabels: ['1'],
      metrics: { time: null, pages: 13, characters: null, sources: 1 },
    });
    expect(breakdown?.categories.slice(1).every((entry) => entry.totals.time === 0)).toBe(true);
    expect(breakdown?.categories.slice(1).every((entry) => entry.subcategories.length === 0)).toBe(
      true,
    );
  });

  it('places an unsplit time total in an unspecified subcategory but splits known pages', () => {
    const pocketcat = getReadingBreakdown('pocketcat');
    const prose = category(pocketcat, 'prose');
    expect(prose?.totals).toEqual({
      time: 13800,
      pages: 158,
      characters: null,
      sources: 3,
    });
    expect(prose?.subcategories.map((entry) => entry.key)).toEqual([
      'novel',
      'nonfiction',
      'unspecified',
    ]);
    expect(prose?.subcategories.map((entry) => entry.metrics)).toEqual([
      { time: null, pages: 151, characters: null, sources: 1 },
      { time: null, pages: 7, characters: null, sources: 2 },
      { time: 13800, pages: null, characters: null, sources: null },
    ]);
    expect(
      prose?.subcategories.map((entry) =>
        entry.shares.pages == null ? null : formatReadingShare(entry.shares.pages),
      ),
    ).toEqual(['95.6%', '4.4%', null]);
    expect(
      prose?.subcategories.map((entry) =>
        entry.shares.time == null ? null : formatReadingShare(entry.shares.time),
      ),
    ).toEqual([null, null, '100.0%']);
    expect(prose?.subcategories[0].titles[0].titleJa).toBe('愚かな薔薇');
    expect(prose?.subcategories[0].titles[0].titleEn).toBe('Oroka na Bara (novel by Onda Riku)');
    expect(prose?.subcategories[1].titles).toHaveLength(2);
    expect(prose?.subcategories[1].titles.map((title) => title.titleJa)).toEqual([
      '妻のこと',
      'お茶好き小話',
    ]);
    expect(prose?.subcategories[2].titles).toEqual([]);
  });

  it('handles a mixed manga/webcomic category with missing time and known pages', () => {
    const dioBerry = getReadingBreakdown('DIO-Berry');
    const manga = category(dioBerry, 'manga_and_comics');
    expect(dioBerry?.totals).toEqual({
      time: 42600,
      pages: 654.5,
      characters: null,
      sources: 12,
    });
    expect(dioBerry?.reportedTotals).toEqual({
      time: 42600,
      pages: 654,
      characters: null,
      sources: 12,
    });
    expect(dioBerry?.notAccountedFor).toEqual({
      time: null,
      pages: -0.5,
      characters: null,
      sources: null,
    });
    expect(manga?.totals).toEqual({
      time: 42600,
      pages: 654.5,
      characters: null,
      sources: 12,
    });
    expect(manga?.subcategories.map((entry) => entry.key)).toEqual([
      'manga',
      'webcomic',
      'unspecified',
    ]);
    expect(manga?.subcategories.map((entry) => entry.metrics)).toEqual([
      { time: null, pages: 618.5, characters: null, sources: 10 },
      { time: null, pages: 36, characters: null, sources: 2 },
      { time: 42600, pages: null, characters: null, sources: null },
    ]);
    const titles = manga?.subcategories[0].titles ?? [];
    expect(titles).toHaveLength(9);
    expect(titles.find((title) => title.titleJa === '吸血鬼と愉快な仲間たち')).toMatchObject({
      volumeCount: 2,
      volumeLabels: ['2', '3'],
      metrics: { time: null, pages: 170, characters: null, sources: 2 },
    });
    expect(titles.map((title) => title.titleJa)).toContain('アフターミッドナイトスキン');
    expect(manga?.subcategories[1].titles.map((title) => title.titleEn)).toEqual([
      'Untenshu to CEO ga Kekkon Suru Hanashi / A Businessman and a Driver',
      'Kaiki Hotel',
    ]);
  });

  it('assigns a single-detailed-category total without inventing title splits', () => {
    const athakaspen = getReadingBreakdown('Athakaspen');
    const manga = category(athakaspen, 'manga_and_comics');
    expect(manga?.subcategories).toHaveLength(1);
    expect(manga?.subcategories[0].metrics).toEqual({
      time: 25200,
      pages: 1280,
      characters: null,
      sources: 4,
    });
    expect(manga?.subcategories[0].titles.map((title) => title.metrics.pages)).toEqual([
      192,
      320,
      null,
      null,
    ]);
    expect(manga?.subcategories[0].titles.map((title) => title.metrics.time)).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('stores parsed volumes on sources and groups ranges by Japanese base title', () => {
    const uglan = getReadingBreakdown('Uglan');
    const uglanTitle = category(uglan, 'manga_and_comics')?.subcategories[0].titles[0];
    expect(uglanTitle).toMatchObject({
      titleJa: 'アネモネは熱を帯びる',
      volumeCount: 4,
      volumeLabels: ['2', '3', '4', '5'],
      metrics: { time: 24300, pages: 478, characters: 29100, sources: 1 },
    });
    expect(uglanTitle?.volumes[0]).toMatchObject({
      id: '96',
      titleJa: 'アネモネは熱を帯びる',
      volume: {
        label: '2–5',
        labels: ['2', '3', '4', '5'],
        numbers: [2, 3, 4, 5],
        count: 4,
        raw: 'tomes 2–5 (read from tome 2 p.112 to tome 5 p.42)',
      },
    });

    const goly = getReadingBreakdown('GolyBidoof');
    const golyManga = category(goly, 'manga_and_comics')?.subcategories[0].titles ?? [];
    expect(golyManga.find((title) => title.titleJa === '魔法使いの嫁')).toMatchObject({
      volumeCount: 1,
      volumeLabels: ['12'],
    });
    const golyProse = category(goly, 'prose')?.subcategories[0].titles ?? [];
    expect(golyProse.find((title) => title.titleJa === '魔法使いの夜')).toMatchObject({
      volumeCount: 1,
      volumeLabels: ['下'],
      volumes: [
        expect.objectContaining({
          volume: expect.objectContaining({ label: '下', numbers: [3], count: 1 }),
        }),
      ],
    });
    expect(golyProse.find((title) => title.titleJa === '成瀬は都を駆け抜ける')).toMatchObject({
      volumeCount: 1,
      volumeLabels: ['#3'],
      volumes: [
        expect.objectContaining({
          volume: expect.objectContaining({ label: '#3', numbers: [3], count: 1 }),
        }),
      ],
    });
    expect(
      golyProse.find((title) => title.titleJa === '貴女。 百合小説アンソロジー'),
    ).toMatchObject({ volumeCount: null, volumeLabels: [] });
  });

  it('reuses a single title group total when the source rows lack values', () => {
    const jablekanji = getReadingBreakdown('jablekanji');
    const title = category(jablekanji, 'manga_and_comics')?.subcategories[0].titles[0];
    expect(title).toMatchObject({
      titleJa: 'ドラゴンボール',
      volumeCount: 3,
      volumeLabels: ['32', '33', '34'],
      metrics: { time: 17178, pages: 685, characters: null, sources: 3 },
    });
    expect(title?.volumes.map((volume) => volume.volume?.label)).toEqual(['32', '33', '34']);
  });

  it('includes the extra Voi source with characters and time', () => {
    const breakdown = getReadingBreakdown('Voi');
    const prose = category(breakdown, 'prose');
    expect(breakdown?.username).toBe('Voi');
    expect(breakdown?.totals).toEqual({
      time: 7440,
      pages: null,
      characters: 7817,
      sources: 1,
    });
    expect(prose?.subcategories).toHaveLength(1);
    expect(prose?.subcategories[0]).toMatchObject({
      key: 'childrens_novel',
      metrics: { time: 7440, pages: null, characters: 7817, sources: 1 },
    });
    expect(prose?.subcategories[0].shares.characters).toBe(100);
    expect(prose?.subcategories[0].titles[0].metrics.characters).toBe(7817);
  });

  it('keeps accounted totals for Lisaveeta while recording the reported time difference', () => {
    const breakdown = getReadingBreakdown('Lisaveeta');
    expect(breakdown).not.toBeNull();
    expect(breakdown?.hasData).toBe(true);
    expect(breakdown?.defaultMetric).toBe('pages');
    expect(breakdown?.totals).toEqual({
      time: null,
      pages: 47,
      characters: null,
      sources: 2,
    });
    expect(breakdown?.reportedTotals).toEqual({
      time: 3600,
      pages: 47,
      characters: null,
      sources: 2,
    });
    expect(breakdown?.notAccountedFor).toEqual({
      time: 3600,
      pages: null,
      characters: null,
      sources: null,
    });
    expect(hasReadingMetricData(breakdown!, 'time')).toBe(false);
    expect(hasReadingMetricData(breakdown!, 'pages')).toBe(true);
    expect(hasReadingMetricData(breakdown!, 'characters')).toBe(false);
    expect(hasReadingMetricData(breakdown!, 'sources')).toBe(true);
    expect(category(breakdown, 'prose')?.subcategories[0]).toMatchObject({
      key: 'nonfiction',
      metrics: { time: null, pages: 4, characters: null, sources: 1 },
    });
    expect(category(breakdown, 'others')?.subcategories[0]).toMatchObject({
      key: 'textbook',
      metrics: { time: null, pages: 43, characters: null, sources: 1 },
    });
  });

  it('reconciles positive and negative residuals against all_stats while keeping accounted totals', () => {
    const christopher = getReadingBreakdown('ChristopherFritz');
    expect(christopher?.totals).toEqual({
      time: 27120,
      pages: 686,
      characters: 46062,
      sources: 8,
    });
    expect(christopher?.reportedTotals.time).toBe(27300);
    expect(christopher?.notAccountedFor).toEqual({
      time: 180,
      pages: null,
      characters: null,
      sources: null,
    });

    const eefara = getReadingBreakdown('eefara');
    expect(eefara?.totals).toEqual({
      time: 10800,
      pages: 203,
      characters: null,
      sources: 2,
    });
    expect(eefara?.reportedTotals.pages).toBe(169);
    expect(eefara?.notAccountedFor).toEqual({
      time: null,
      pages: -34,
      characters: null,
      sources: null,
    });
    expect(formatReadingShare(category(eefara, 'prose')!.shares.pages ?? 0)).toBe('16.7%');
    expect(formatReadingShare(category(eefara, 'manga_and_comics')!.shares.pages ?? 0)).toBe(
      '83.3%',
    );

    const shuly = getReadingBreakdown('shuly');
    expect(shuly?.totals.characters).toBe(4616);
    expect(shuly?.reportedTotals.characters).toBe(4614);
    expect(shuly?.notAccountedFor.characters).toBe(-2);

    const bakin = getReadingBreakdown('BakinSencho');
    expect(bakin?.totals.time).toBe(54548);
    expect(bakin?.reportedTotals.time).toBe(54548);
    expect(bakin?.notAccountedFor.time).toBeNull();
  });

  it('keeps semantic totals when all_stats does not report a metric', () => {
    const uglan = getReadingBreakdown('Uglan');
    expect(uglan?.totals.characters).toBe(29100);
    expect(uglan?.reportedTotals.characters).toBeNull();
    expect(uglan?.notAccountedFor.characters).toBeNull();
    expect(category(uglan, 'manga_and_comics')?.shares.characters).toBe(100);
  });

  it('treats zero pages as recorded but unavailable for the chart', () => {
    const breakdown = getReadingBreakdown('Javerend');
    expect(breakdown?.totals.pages).toBe(0);
    expect(hasReadingMetricData(breakdown!, 'pages')).toBe(false);
    expect(hasReadingMetricData(breakdown!, 'time')).toBe(true);
    expect(hasReadingMetricData(breakdown!, 'characters')).toBe(true);
    expect(defaultReadingMetric(breakdown!.totals)).toBe('time');
  });

  it('returns null for an unknown reader', () => {
    expect(getReadingBreakdown('nobody-here')).toBeNull();
    expect(getReadingBreakdown('')).toBeNull();
  });
});

describe('selected-marathon user breakdowns and volume preservation', () => {
  it('aggregates an individual user across their selected included marathons', () => {
    const breakdown = getReadingBreakdown('GolyBidoof', ['Summer 2025', 'Winter 2026']);
    expect(breakdown).not.toBeNull();
    expect(breakdown?.username).toBe('GolyBidoof');
    expect(breakdown?.totals).toMatchObject({
      time: 65340,
      pages: 1620,
      sources: 9,
    });
    expect(breakdown?.reportedTotals.time).toBe(65640);

    const onlySummer = getReadingBreakdown('GolyBidoof', ['Summer 2025']);
    expect(onlySummer?.totals).toMatchObject({
      time: 36720,
      pages: 997,
      sources: 2,
    });
    expect(onlySummer?.username).toBe('GolyBidoof');
  });

  it('keeps known all-time title and hidden-reader volume labels instead of dropping them', () => {
    const allTime = getAllTimeReadingBreakdown([
      'Summer 2024',
      'Fall 2024',
      'Winter 2024',
      'Spring 2025',
      'Summer 2025',
      'Autumn 2025',
      'Winter 2025',
      'Spring 2026',
      'Summer 2026',
      'Autumn 2026',
      'Winter 2026',
    ]);
    const titles =
      allTime?.categories
        .flatMap((entry) => entry.subcategories)
        .flatMap((subcategory) => subcategory.titles) ?? [];
    const frieren = titles.find((title) => title.titleJa === '葬送のフリーレン');
    expect(frieren).toMatchObject({
      readerCount: 9,
      hiddenReaderCount: 5,
      volumeCount: 12,
      volumeLabels: ['1', '2', '3', '5', '6', '7', '8', '9', '10', '12', '14', '15'],
      hiddenReaderMetrics: { time: 60420, pages: 648, characters: null, sources: 11 },
      hiddenReaderVolumeLabels: ['1', '2', '5'],
      metrics: { time: 142020, pages: 2114, sources: 30 },
    });
    expect(frieren?.readers.map((reader) => reader.user)).toEqual([
      'araigoshi',
      'DIO-Berry',
      'mitrac',
      'shuly',
    ]);
  });
});

describe('integrated marathon breakdowns', () => {
  it('loads every marathon breakdown and exposes unknown marathons as null', () => {
    const marathons = [
      'Summer 2024',
      'Fall 2024',
      'Winter 2024',
      'Spring 2025',
      'Summer 2025',
      'Autumn 2025',
      'Winter 2025',
      'Spring 2026',
      'Summer 2026',
      'Autumn 2026',
      'Winter 2026',
    ];
    for (const marathon of marathons) {
      expect(hasMarathonBreakdown(marathon)).toBe(true);
      const breakdown = getMarathonReadingBreakdown(marathon);
      expect(breakdown?.username).toBe(marathon);
      expect(breakdown?.totals.sources).toBeGreaterThan(0);
    }
    expect(hasMarathonBreakdown('Winter 2027')).toBe(false);

    const summer2024 = getMarathonReadingBreakdown('Summer 2024');
    expect(summer2024?.totals.time).toBe(164580);
    expect(summer2024?.reportedTotals.time).toBe(186600);
    expect(summer2024?.notAccountedFor.time).toBe(22020);
    expect(summer2024?.categories.some((entry) => entry.subcategories.length > 0)).toBe(true);
    expect(getMarathonReadingBreakdown('Winter 2027')).toBeNull();
  });

  it('aggregates selected marathons for all time and merges readers across them', () => {
    const allTime = getAllTimeReadingBreakdown(['Summer 2024', 'Summer 2025', 'Winter 2026']);
    expect(allTime).not.toBeNull();
    expect(allTime?.totals).toEqual({
      time: 2012012,
      pages: 27812.5,
      characters: 870885,
      sources: 344,
    });
    expect(allTime?.reportedTotals).toEqual({
      time: 2212646,
      pages: 28937,
      characters: 662930,
      sources: 356,
    });
    expect(allTime?.notAccountedFor).toEqual({
      time: 200634,
      pages: 1124.5,
      characters: -207955,
      sources: 12,
    });

    const manga = category(allTime, 'manga_and_comics');
    const titles = manga?.subcategories.flatMap((subcategory) => subcategory.titles) ?? [];
    const michiboshi = titles.find((title) => title.titleJa === '三ツ星カラーズ');
    expect(michiboshi).toMatchObject({
      readerCount: 1,
      marathonNames: ['Summer 2024', 'Winter 2026'],
      metrics: { time: 3960, pages: 82, characters: null, sources: 2 },
    });
    expect(michiboshi).toMatchObject({
      readerCount: 1,
      hiddenReaderCount: 1,
      hiddenReaderMetrics: { time: 3960, pages: 82, characters: null, sources: 2 },
    });
    expect(michiboshi?.readers).toEqual([]);

    const allTimeSelections = getAllTimeReadingBreakdown([
      'Summer 2024',
      'Summer 2025',
      'Winter 2026',
      'Autumn 2025',
    ]);
    const selectedTitles =
      allTimeSelections?.categories
        .flatMap((entry) => entry.subcategories)
        .flatMap((subcategory) => subcategory.titles) ?? [];
    const yotsuba = selectedTitles.find((title) => title.titleJa === 'よつばと！');
    expect(yotsuba?.marathonVolumeLabels).toEqual({
      'Summer 2024': ['4', '6'],
      'Summer 2025': ['3', '6', '12'],
      'Winter 2026': ['2'],
      'Autumn 2025': ['14', '15'],
    });

    expect(getAllTimeReadingBreakdown(['Winter 2027', 'Spring 2027'])).toBeNull();
  });
});
