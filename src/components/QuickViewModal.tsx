'use client';

import he from 'he';
import {
  ArrowLeft,
  ExternalLink,
  Layers,
  Play,
  Shuffle,
  Star,
  X,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  QUICKVIEW_OPEN_EVENT,
  QuickViewPayload,
  ROULETTE_OPEN_EVENT,
} from '@/lib/cinema-events';
import {
  DoubanSubjectDetail,
  getDoubanBackdrop,
  getDoubanCategories,
  getDoubanSimilar,
  getDoubanSubjectDetail,
  upgradeDoubanImageToHD,
} from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';

function formatRatingCount(count?: number): string {
  if (!count || count <= 0) return '';
  if (count >= 10000) {
    return `${(count / 10000).toFixed(1)}万人评`;
  }
  return `${count}人评`;
}

export default function QuickViewModal() {
  const router = useRouter();
  const [stack, setStack] = useState<QuickViewPayload[]>([]);
  const [roulettePool, setRoulettePool] = useState<QuickViewPayload[]>([]);
  const [rouletteSeenIds, setRouletteSeenIds] = useState<Set<string>>(
    () => new Set()
  );
  const rouletteFetchingRef = useRef(false);
  const [detail, setDetail] = useState<DoubanSubjectDetail | null>(null);
  const [backdrop, setBackdrop] = useState<string | null>(null);
  const [similar, setSimilar] = useState<
    Array<DoubanItem & { kind: 'movie' | 'tv' }>
  >([]);
  const [loading, setLoading] = useState(false);

  const modalScrollRef = useRef<HTMLDivElement>(null);
  const current = stack.length > 0 ? stack[stack.length - 1] : null;

  const pickRandomFromPool = useCallback(
    (pool: QuickViewPayload[], seen: Set<string>): QuickViewPayload | null => {
      if (pool.length === 0) return null;
      const unseen = pool.filter(
        (item) => !seen.has(`${item.kind}_${item.id}`)
      );
      const candidates = unseen.length > 0 ? unseen : pool;
      return candidates[Math.floor(Math.random() * candidates.length)] || null;
    },
    []
  );

  const closeAll = useCallback(() => {
    setStack([]);
    setRoulettePool([]);
    setDetail(null);
    setBackdrop(null);
    setSimilar([]);
  }, []);

  const goBack = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : []));
  }, []);

  const handleReroll = useCallback(() => {
    if (roulettePool.length <= 1) return;
    const next = pickRandomFromPool(roulettePool, rouletteSeenIds);
    if (!next) return;
    setRouletteSeenIds((prev) => {
      const nextSet = new Set(prev);
      if (nextSet.size >= roulettePool.length) nextSet.clear();
      nextSet.add(`${next.kind}_${next.id}`);
      return nextSet;
    });
    setStack([next]);
  }, [roulettePool, rouletteSeenIds, pickRandomFromPool]);

  // 监听全局打开事件、随机挑片事件 & Esc 关闭
  useEffect(() => {
    const handleOpen = (e: Event) => {
      const payload = (e as CustomEvent<QuickViewPayload>).detail;
      if (!payload?.id) return;
      if (payload.rerollPool && payload.rerollPool.length > 1) {
        setRoulettePool(payload.rerollPool);
        setRouletteSeenIds(new Set([`${payload.kind}_${payload.id}`]));
      } else {
        setRoulettePool([]);
      }
      setStack([payload]);
    };

    const handleRoulette = async (e: Event) => {
      const customPool = (e as CustomEvent<{ pool?: QuickViewPayload[] }>)
        .detail?.pool;
      if (customPool && customPool.length > 0) {
        const chosen = pickRandomFromPool(customPool, new Set());
        if (chosen) {
          setRoulettePool(customPool);
          setRouletteSeenIds(new Set([`${chosen.kind}_${chosen.id}`]));
          setStack([chosen]);
        }
        return;
      }

      if (rouletteFetchingRef.current) return;
      rouletteFetchingRef.current = true;
      try {
        const [topMovies, hotTv] = await Promise.allSettled([
          getDoubanCategories({
            kind: 'movie',
            category: '豆瓣高分',
            type: '全部',
            pageLimit: 24,
          }),
          getDoubanCategories({
            kind: 'tv',
            category: 'tv',
            type: 'tv',
            pageLimit: 16,
          }),
        ]);
        const assembled: QuickViewPayload[] = [];
        if (topMovies.status === 'fulfilled' && topMovies.value.code === 200) {
          topMovies.value.list.forEach((m) =>
            assembled.push({
              id: m.id,
              kind: 'movie',
              title: he.decode(m.title || ''),
              poster: m.poster,
              rate: m.rate,
              year: m.year,
              subtitle: m.subtitle,
            })
          );
        }
        if (hotTv.status === 'fulfilled' && hotTv.value.code === 200) {
          hotTv.value.list
            .filter((t) => !t.rate || Number(t.rate) >= 7.2)
            .forEach((t) =>
              assembled.push({
                id: t.id,
                kind: 'tv',
                title: he.decode(t.title || ''),
                poster: t.poster,
                rate: t.rate,
                year: t.year,
                subtitle: t.subtitle,
              })
            );
        }
        const chosen = pickRandomFromPool(assembled, new Set());
        if (chosen) {
          setRoulettePool(assembled);
          setRouletteSeenIds(new Set([`${chosen.kind}_${chosen.id}`]));
          setStack([chosen]);
        }
      } finally {
        rouletteFetchingRef.current = false;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack.length > 0) {
        e.preventDefault();
        closeAll();
      }
    };

    window.addEventListener(QUICKVIEW_OPEN_EVENT, handleOpen);
    window.addEventListener(ROULETTE_OPEN_EVENT, handleRoulette);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(QUICKVIEW_OPEN_EVENT, handleOpen);
      window.removeEventListener(ROULETTE_OPEN_EVENT, handleRoulette);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [stack.length, closeAll, pickRandomFromPool]);

  // 锁定页面滚动
  useEffect(() => {
    if (!current) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [current]);

  // 并行拉取 1600px 宽屏剧照 + 完整豆瓣详情 + 相似推荐
  useEffect(() => {
    if (!current) return;
    let cancelled = false;

    setDetail(null);
    setBackdrop(null);
    setSimilar([]);

    if (modalScrollRef.current) {
      modalScrollRef.current.scrollTop = 0;
    }

    // Bangumi 条目不走豆瓣详情接口，仅展示基础信息
    if (current.isBangumi) {
      setLoading(false);
      return;
    }

    setLoading(true);

    Promise.allSettled([
      getDoubanBackdrop(current.id, current.kind),
      getDoubanSubjectDetail(current.id, current.kind),
      getDoubanSimilar(current.id, current.kind),
    ]).then(([bgRes, detRes, simRes]) => {
      if (cancelled) return;
      if (bgRes.status === 'fulfilled' && bgRes.value) {
        setBackdrop(bgRes.value);
      }
      if (detRes.status === 'fulfilled' && detRes.value) {
        setDetail(detRes.value);
      }
      if (simRes.status === 'fulfilled' && simRes.value) {
        setSimilar(simRes.value);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [current]);

  if (!current) return null;

  const titleText = he.decode(detail?.title || current.title || '');
  const originalTitle =
    detail?.originalTitle && detail.originalTitle !== titleText
      ? he.decode(detail.originalTitle)
      : '';
  const effectiveKind = detail?.kind || current.kind;
  const effectiveYear = detail?.year || current.year || '';
  const effectiveRate = detail?.rate || current.rate || '';
  const hdPoster = processImageUrl(
    upgradeDoubanImageToHD(detail?.poster || current.poster || '')
  );
  const hdWideStill = backdrop ? processImageUrl(backdrop) : null;
  const ratingCountLabel = formatRatingCount(detail?.ratingCount);

  const handlePlay = () => {
    const params = new URLSearchParams({
      title: titleText,
      ...(effectiveYear ? { year: effectiveYear } : {}),
      stype: effectiveKind,
    });
    closeAll();
    router.push(`/play?${params.toString()}`);
  };

  const handleAllSources = () => {
    closeAll();
    router.push(`/search?q=${encodeURIComponent(titleText)}`);
  };

  const externalUrl = current.isBangumi
    ? `https://bgm.tv/subject/${current.id}`
    : `https://movie.douban.com/subject/${current.id}`;

  return (
    <div
      className='fixed inset-0 z-[850] flex items-end sm:items-center justify-center sm:p-6'
      role='dialog'
      aria-modal='true'
      aria-label={titleText}
    >
      {/* 深色毛玻璃背景 */}
      <div
        className='fixed inset-0 bg-black/78 backdrop-blur-md transition-opacity'
        onClick={closeAll}
      />

      {/* 影院详情浮层容器 */}
      <div
        ref={modalScrollRef}
        className='relative z-10 w-full max-w-[840px] max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#161619] border border-white/[0.09] shadow-[0_36px_110px_rgba(0,0,0,0.92)] animate-cinema-fade'
      >
        {/* 顶部极细高光边 */}
        <div className='pointer-events-none sticky top-0 z-30 h-px w-full bg-gradient-to-r from-transparent via-white/30 to-transparent' />

        {/* 16:9 宽银幕影院主舞台 */}
        <div className='relative w-full aspect-[16/10] sm:aspect-[16/9] min-h-[260px] max-h-[440px] overflow-hidden bg-[#101012] select-none'>
          {hdWideStill ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              key={current.id + '-still'}
              src={hdWideStill}
              alt={titleText}
              referrerPolicy='no-referrer'
              className='w-full h-full object-cover object-[center_26%] animate-ken-burns'
            />
          ) : (
            <>
              {hdPoster && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={hdPoster}
                  alt=''
                  aria-hidden='true'
                  referrerPolicy='no-referrer'
                  className='w-full h-full object-cover scale-125 blur-3xl opacity-50 saturate-150'
                />
              )}
              {hdPoster && (
                <div className='hidden sm:block absolute right-10 top-1/2 -translate-y-1/2 z-10 w-[148px] aspect-[2/3] rounded-lg overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.85)] ring-1 ring-white/20'>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={hdPoster}
                    alt={titleText}
                    referrerPolicy='no-referrer'
                    className='w-full h-full object-cover'
                  />
                </div>
              )}
            </>
          )}

          {/* 细微胶片质感 & 精密渐晕 */}
          <div className='absolute inset-0 cinema-grain pointer-events-none' />
          <div className='absolute inset-0 bg-gradient-to-t from-[#161619] via-[#161619]/45 to-black/30' />
          <div className='absolute inset-0 bg-gradient-to-r from-[#161619]/85 via-[#161619]/30 to-transparent sm:w-[72%]' />

          {/* 顶部操作按钮（返回栈 + 关闭） */}
          <div className='absolute top-4 inset-x-4 sm:inset-x-6 z-20 flex items-center justify-between'>
            <div>
              {stack.length > 1 && (
                <button
                  type='button'
                  onClick={goBack}
                  className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/60 hover:bg-white/20 text-white/90 text-xs font-medium backdrop-blur-xl border border-white/15 transition-all'
                >
                  <ArrowLeft className='w-3.5 h-3.5' />
                  返回上一部
                </button>
              )}
            </div>
            <button
              type='button'
              onClick={closeAll}
              aria-label='关闭详情'
              className='w-9 h-9 rounded-full bg-black/60 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-xl border border-white/15 transition-all hover:scale-105 active:scale-95'
            >
              <X className='w-4 h-4' />
            </button>
          </div>

          {/* 左下角主标题与核心 CTA */}
          <div className='absolute inset-x-0 bottom-0 z-20 px-5 sm:px-8 pb-5 sm:pb-7'>
            {originalTitle && (
              <p className='text-[11px] sm:text-xs font-semibold tracking-[0.18em] uppercase text-white/55 mb-1 truncate max-w-md'>
                {originalTitle}
              </p>
            )}
            <h2 className='text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight drop-shadow-[0_6px_24px_rgba(0,0,0,0.9)] line-clamp-2'>
              {titleText}
            </h2>

            <div className='flex flex-wrap items-center gap-2.5 sm:gap-3 mt-4'>
              <button
                type='button'
                onClick={handlePlay}
                className='group inline-flex items-center gap-2 px-6 sm:px-7 py-2.5 rounded-md bg-white text-black font-bold text-sm hover:bg-white/90 hover:scale-[1.02] active:scale-95 transition-all shadow-[0_10px_28px_rgba(0,0,0,0.5)]'
              >
                <Play className='w-4 h-4 fill-black transition-transform group-hover:scale-110' />
                立即播放
              </button>
              <button
                type='button'
                onClick={handleAllSources}
                className='inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-md bg-white/[0.12] hover:bg-white/[0.22] backdrop-blur-xl border border-white/15 text-white font-semibold text-sm transition-all active:scale-95'
              >
                <Layers className='w-4 h-4' />
                全部片源
              </button>
              {roulettePool.length > 1 && (
                <button
                  type='button'
                  onClick={handleReroll}
                  className='inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-md bg-[#E50914]/85 hover:bg-[#E50914] backdrop-blur-xl border border-[#E50914]/60 text-white font-semibold text-sm transition-all active:scale-95 shadow-lg'
                >
                  <Shuffle className='w-4 h-4' />
                  换一部
                </button>
              )}
              <a
                href={externalUrl}
                target='_blank'
                rel='noopener noreferrer'
                title={current.isBangumi ? '在 Bangumi 查看' : '在豆瓣查看'}
                className='inline-flex items-center justify-center w-10 h-10 rounded-md bg-white/[0.08] hover:bg-white/[0.18] backdrop-blur-xl border border-white/12 text-white/80 hover:text-white transition-all'
              >
                <ExternalLink className='w-4 h-4' />
              </a>
            </div>
          </div>
        </div>

        {/* 主体影展信息区 */}
        <div className='px-5 sm:px-8 pt-2 pb-8 space-y-7'>
          {/* 元信息条 */}
          <div className='flex flex-wrap items-center gap-2.5 text-xs sm:text-[13px] font-medium'>
            {effectiveRate && (
              <span className='inline-flex items-center gap-1 text-[#46d369] font-bold'>
                <Star className='w-3.5 h-3.5 fill-[#46d369]' />
                {current.isBangumi
                  ? `Bangumi ${effectiveRate}`
                  : `豆瓣 ${effectiveRate}`}
                {ratingCountLabel && (
                  <span className='text-white/40 font-normal ml-0.5'>
                    ({ratingCountLabel})
                  </span>
                )}
              </span>
            )}
            {effectiveYear && (
              <span className='text-white/85 font-semibold'>
                {effectiveYear}
              </span>
            )}
            {detail?.countries && detail.countries.length > 0 && (
              <>
                <span className='text-white/25'>·</span>
                <span className='text-white/75'>
                  {detail.countries.slice(0, 2).join(' / ')}
                </span>
              </>
            )}
            {detail?.episodesCount ? (
              <>
                <span className='text-white/25'>·</span>
                <span className='text-white/75'>
                  共 {detail.episodesCount} 集
                </span>
              </>
            ) : detail?.durations && detail.durations.length > 0 ? (
              <>
                <span className='text-white/25'>·</span>
                <span className='text-white/75'>{detail.durations[0]}</span>
              </>
            ) : null}
            {detail?.genres?.slice(0, 4).map((g) => (
              <span
                key={g}
                className='px-2 py-0.5 rounded bg-white/[0.06] border border-white/[0.08] text-white/80 text-[11px]'
              >
                {g}
              </span>
            ))}
          </div>

          {/* 剧情简介 + 主创阵容双栏排版 */}
          <div className='grid grid-cols-1 md:grid-cols-3 gap-6'>
            <div className='md:col-span-2 space-y-2'>
              <h3 className='text-[11px] font-semibold tracking-widest uppercase text-white/40'>
                剧情简介
              </h3>
              {loading ? (
                <div className='space-y-2.5 pt-1'>
                  <div className='h-3.5 w-full rounded cinema-shimmer' />
                  <div className='h-3.5 w-11/12 rounded cinema-shimmer' />
                  <div className='h-3.5 w-4/5 rounded cinema-shimmer' />
                </div>
              ) : detail?.intro ? (
                <p className='text-sm sm:text-[15px] text-white/80 leading-[1.8] whitespace-pre-line'>
                  {detail.intro}
                </p>
              ) : (
                <p className='text-sm text-white/45 leading-relaxed'>
                  {current.subtitle ||
                    '点击上方「立即播放」将自动检索全网高清无广片源，或点「全部片源」自选线路。'}
                </p>
              )}
            </div>

            <div className='space-y-3 text-xs sm:text-[13px] md:border-l md:border-white/[0.07] md:pl-6'>
              {loading ? (
                <div className='space-y-3 pt-1'>
                  <div className='h-3.5 w-3/4 rounded cinema-shimmer' />
                  <div className='h-3.5 w-full rounded cinema-shimmer' />
                  <div className='h-3.5 w-2/3 rounded cinema-shimmer' />
                </div>
              ) : (
                <>
                  {detail?.directors && detail.directors.length > 0 && (
                    <div>
                      <span className='text-white/40'>导演：</span>
                      <span className='text-white/85'>
                        {detail.directors.join(' / ')}
                      </span>
                    </div>
                  )}
                  {detail?.actors && detail.actors.length > 0 && (
                    <div>
                      <span className='text-white/40'>主演：</span>
                      <span className='text-white/85 leading-relaxed'>
                        {detail.actors.join(' / ')}
                      </span>
                    </div>
                  )}
                  {detail?.pubdate && (
                    <div>
                      <span className='text-white/40'>上映：</span>
                      <span className='text-white/85'>{detail.pubdate}</span>
                    </div>
                  )}
                  {!detail?.directors?.length &&
                    !detail?.actors?.length &&
                    current.subtitle && (
                      <div>
                        <span className='text-white/40'>信息：</span>
                        <span className='text-white/80'>
                          {current.subtitle}
                        </span>
                      </div>
                    )}
                </>
              )}
            </div>
          </div>

          {/* 相似高分推荐 */}
          {similar.length > 0 && (
            <div className='pt-5 border-t border-white/[0.07]'>
              <div className='flex items-center gap-2 mb-4'>
                <span className='w-1 h-4 rounded-full bg-[#E50914]' />
                <h3 className='text-sm sm:text-base font-bold text-white'>
                  更多类似推荐
                </h3>
              </div>
              <div className='grid grid-cols-2 sm:grid-cols-4 gap-3.5'>
                {similar.slice(0, 8).map((item) => {
                  const simTitle = he.decode(item.title || '');
                  return (
                    <div
                      key={item.id}
                      onClick={() =>
                        setStack((prev) => [
                          ...prev,
                          {
                            id: item.id,
                            kind: item.kind,
                            title: simTitle,
                            poster: item.poster,
                            rate: item.rate,
                            year: item.year,
                          },
                        ])
                      }
                      className='group cursor-pointer space-y-1.5'
                    >
                      <div className='relative aspect-[2/3] rounded-lg overflow-hidden bg-[#222226] ring-1 ring-white/10 group-hover:ring-white/30 transition-all duration-300 group-hover:-translate-y-1'>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={processImageUrl(item.poster)}
                          alt={simTitle}
                          loading='lazy'
                          referrerPolicy='no-referrer'
                          className='w-full h-full object-cover transition-transform duration-500 group-hover:scale-105'
                        />
                        {item.rate && (
                          <span className='absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-md text-[#f5c518] text-[10px] font-bold border border-white/10'>
                            ★ {item.rate}
                          </span>
                        )}
                        <button
                          type='button'
                          aria-label={`播放 ${simTitle}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            const params = new URLSearchParams({
                              title: simTitle,
                              ...(item.year ? { year: item.year } : {}),
                              stype: item.kind,
                            });
                            closeAll();
                            router.push(`/play?${params.toString()}`);
                          }}
                          className='opacity-0 group-hover:opacity-100 absolute bottom-2 right-2 w-8 h-8 rounded-full bg-white/95 hover:bg-[#E50914] text-black hover:text-white flex items-center justify-center shadow-lg transition-all'
                        >
                          <Play className='w-3.5 h-3.5 fill-current ml-0.5' />
                        </button>
                      </div>
                      <p className='text-xs font-medium text-white/85 group-hover:text-white truncate'>
                        {simTitle}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
