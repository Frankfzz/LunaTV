'use client';

import he from 'he';
import { ChevronLeft, ChevronRight, Info, Play, Star } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

import { openQuickView } from '@/lib/cinema-events';
import { getDoubanBackdrop, upgradeDoubanImageToHD } from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';

interface HeroItem extends DoubanItem {
  kind: 'movie' | 'tv';
}

interface HeroBannerProps {
  movies: DoubanItem[];
  tvShows: DoubanItem[];
  loading: boolean;
}

function parseSubtitleMeta(subtitle?: string) {
  if (!subtitle) return { region: '', genres: [] as string[], credits: '' };
  const parts = subtitle
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
  // 豆瓣 card_subtitle 典型格式：2026 / 美国 / 科幻 惊悚 / 导演 / 主演
  const nonYear = parts.filter((p) => !/^\d{4}$/.test(p));
  const region = nonYear[0] || '';
  const genres = nonYear[1]
    ? nonYear[1].split(/\s+/).filter(Boolean).slice(0, 3)
    : [];
  const credits = nonYear.slice(2).join(' · ');
  return { region, genres, credits };
}

/**
 * 旗舰全屏电影巨幕（1600px 高清宽屏剧照 + 慢镜头 Ken Burns + 实时进度条）
 */
export default function HeroBanner({
  movies,
  tvShows,
  loading,
}: HeroBannerProps) {
  const router = useRouter();
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [backdropMap, setBackdropMap] = useState<Record<string, string>>({});
  const sectionRef = useRef<HTMLElement | null>(null);
  const parallaxRafRef = useRef<number | null>(null);
  const finePointerRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const fine = window.matchMedia(
      '(hover: hover) and (pointer: fine)'
    ).matches;
    const reduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    finePointerRef.current = fine && !reduced;
    return () => {
      if (parallaxRafRef.current !== null) {
        cancelAnimationFrame(parallaxRafRef.current);
      }
    };
  }, []);

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!finePointerRef.current || !sectionRef.current) return;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (parallaxRafRef.current !== null) {
      cancelAnimationFrame(parallaxRafRef.current);
    }
    parallaxRafRef.current = requestAnimationFrame(() => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((clientY - rect.top) / rect.height - 0.5) * 2;
      el.style.setProperty('--hero-x', nx.toFixed(3));
      el.style.setProperty('--hero-y', ny.toFixed(3));
    });
  };

  const resetHeroParallax = () => {
    if (parallaxRafRef.current !== null) {
      cancelAnimationFrame(parallaxRafRef.current);
      parallaxRafRef.current = null;
    }
    const el = sectionRef.current;
    if (!el) return;
    el.style.setProperty('--hero-x', '0');
    el.style.setProperty('--hero-y', '0');
  };

  const featured = useMemo<HeroItem[]>(() => {
    const m = movies
      .slice(0, 4)
      .map((item) => ({ ...item, kind: 'movie' as const }));
    const t = tvShows
      .slice(0, 3)
      .map((item) => ({ ...item, kind: 'tv' as const }));
    const mixed: HeroItem[] = [];
    const maxLen = Math.max(m.length, t.length);
    for (let i = 0; i < maxLen; i++) {
      if (m[i]) mixed.push(m[i]);
      if (t[i]) mixed.push(t[i]);
    }
    return mixed.slice(0, 6);
  }, [movies, tvShows]);

  // 按需优先拉取当前帧 1600px 宽屏剧照，空闲后仅预取下一帧（避免首屏 6 路并发抢占带宽）
  useEffect(() => {
    if (featured.length === 0) return;
    let cancelled = false;
    const count = featured.length;
    const currIdx = activeIdx % count;
    const curr = featured[currIdx];
    const next = featured[(currIdx + 1) % count];

    const fetchOne = (item: HeroItem) => {
      const key = `${item.kind}_${item.id}`;
      getDoubanBackdrop(item.id, item.kind).then((url) => {
        if (!cancelled && url) {
          setBackdropMap((prev) =>
            prev[key] === url ? prev : { ...prev, [key]: url }
          );
        }
      });
    };

    // 当前主图立即加载
    fetchOne(curr);

    // 下一张剧照在首屏稳定后 900ms 静默预热
    const prefetchTimer =
      count > 1
        ? setTimeout(() => {
            if (!cancelled) fetchOne(next);
          }, 900)
        : null;

    return () => {
      cancelled = true;
      if (prefetchTimer) clearTimeout(prefetchTimer);
    };
  }, [featured, activeIdx]);

  // 自动轮播（8s，悬停暂停）
  useEffect(() => {
    if (featured.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % featured.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [featured.length, isPaused]);

  if (loading || featured.length === 0) {
    return (
      <div className='relative w-full h-[68vh] sm:h-[80vh] min-h-[480px] max-h-[820px] bg-[#141414] overflow-hidden'>
        <div className='absolute inset-0 cinema-shimmer opacity-35' />
        <div className='absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#141414] to-transparent' />
      </div>
    );
  }

  const count = featured.length;
  const currentIdx = activeIdx % count;
  const current = featured[currentIdx];
  const backdropKey = `${current.kind}_${current.id}`;
  const hdWideStill = backdropMap[backdropKey]
    ? processImageUrl(backdropMap[backdropKey])
    : null;
  const hdPoster = processImageUrl(upgradeDoubanImageToHD(current.poster));
  const titleText = he.decode(current.title || '');
  const meta = parseSubtitleMeta(current.subtitle);

  const handlePlay = () => {
    const params = new URLSearchParams({
      title: titleText,
      ...(current.year ? { year: current.year } : {}),
      stype: current.kind,
    });
    router.push(`/play?${params.toString()}`);
  };

  const handleQuickView = () => {
    openQuickView({
      id: current.id,
      kind: current.kind,
      title: titleText,
      poster: current.poster,
      rate: current.rate,
      year: current.year,
      subtitle: current.subtitle,
    });
  };

  const goPrev = () => setActiveIdx((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % count);

  return (
    <section
      ref={sectionRef}
      className='relative w-full h-[68vh] sm:h-[80vh] min-h-[500px] max-h-[820px] overflow-hidden select-none bg-[#141414]'
      onMouseEnter={() => setIsPaused(true)}
      onMouseMove={handleHeroMouseMove}
      onMouseLeave={() => {
        setIsPaused(false);
        resetHeroParallax();
      }}
    >
      {/* 平面 1（远景层）：全宽影院视觉舞台，随光标微弱反向推轨视差 */}
      <div className='cinema-hero-far absolute inset-0 overflow-hidden'>
        {hdWideStill ? (
          /* 真实 1600px 高清宽银幕电影剧照 + 慢镜头 Ken Burns 呼吸感 */
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            key={backdropKey + '-still'}
            src={hdWideStill}
            alt={titleText}
            fetchPriority='high'
            decoding='async'
            referrerPolicy='no-referrer'
            className='w-full h-full object-cover object-[center_28%] animate-ken-burns transition-opacity duration-700'
          />
        ) : (
          /* 尚未拉到宽屏剧照时的优雅高清兜底：丝滑影院氛围光晕（绝不放大模糊像素） */
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={backdropKey + '-ambient'}
              src={hdPoster}
              alt=''
              aria-hidden='true'
              referrerPolicy='no-referrer'
              className='w-full h-full object-cover object-center scale-125 blur-3xl opacity-55 saturate-150 transition-all duration-1000'
            />
            {/* 右侧高清无裁切 1080p 海报优雅呈现 */}
            <div className='hidden sm:flex absolute right-14 lg:right-24 top-1/2 -translate-y-1/2 z-10 items-center'>
              <div className='relative w-[220px] lg:w-[270px] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_32px_80px_rgba(0,0,0,0.9)] ring-1 ring-white/20 animate-cinema-fade'>
                <div className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/60 to-transparent z-20' />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={hdPoster}
                  alt={titleText}
                  referrerPolicy='no-referrer'
                  className='w-full h-full object-cover'
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* 平面 2（中景大气层）：柔和影院顶光束与极细胶片颗粒纹理 */}
      <div className='cinema-hero-mid pointer-events-none absolute inset-0'>
        <div
          className='absolute -top-24 right-[18%] w-[520px] h-[420px] rounded-full opacity-25 blur-[120px]'
          style={{
            background:
              'radial-gradient(circle, rgba(229,9,20,0.35) 0%, rgba(255,255,255,0.06) 45%, transparent 75%)',
          }}
        />
        <div className='absolute inset-0 cinema-grain' />
      </div>

      {/* 多层精密影院暗角渐晕（保证顶栏、左侧文字与底部无缝过渡） */}
      <div className='absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/80 via-black/35 to-transparent' />
      <div className='absolute inset-0 bg-gradient-to-r from-[#141414]/95 via-[#141414]/60 to-transparent sm:w-[70%]' />
      <div className='absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-[#f5f5f5] via-[#141414]/82 to-transparent dark:from-[#141414] dark:via-[#141414]/85 dark:to-transparent' />

      {/* 平面 3（前景主体层）：左下角电影级排版与操作区，轻微正向景深分离 */}
      <div className='relative z-20 h-full max-w-[1560px] mx-auto px-5 sm:px-14 flex flex-col justify-end pb-16 sm:pb-24'>
        <div
          key={backdropKey + '-content'}
          className='cinema-hero-near max-w-xl lg:max-w-2xl space-y-3.5 sm:space-y-4 animate-cinema-fade'
        >
          {/* 红色精选徽标 + 英文副标 */}
          <div className='flex items-center gap-3'>
            <span className='inline-flex items-center justify-center w-5 h-6 rounded-[3px] bg-[#E50914] text-white text-xs font-black shadow-[0_0_18px_rgba(229,9,20,0.65)]'>
              L
            </span>
            <span className='text-xs sm:text-sm font-bold tracking-[0.26em] uppercase text-white/80'>
              {current.kind === 'movie'
                ? '精选电影 · FILM'
                : '热播剧集 · SERIES'}
            </span>
          </div>

          {/* 影片主标题 */}
          <h1 className='text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.08] drop-shadow-[0_8px_32px_rgba(0,0,0,0.95)] line-clamp-2'>
            {titleText}
          </h1>

          {/* 元信息条：豆瓣高分 + 年份 + 地区 + 类型 */}
          <div className='flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs sm:text-sm font-semibold'>
            {current.rate && (
              <span className='inline-flex items-center gap-1 text-[#46d369] font-bold'>
                <Star className='w-3.5 h-3.5 fill-[#46d369]' />
                豆瓣 {current.rate}
              </span>
            )}
            {current.year && (
              <span className='text-white/85'>{current.year}</span>
            )}
            {meta.region && (
              <>
                <span className='text-white/35'>·</span>
                <span className='text-white/80'>{meta.region}</span>
              </>
            )}
            {meta.genres.map((g) => (
              <span
                key={g}
                className='px-2 py-0.5 rounded bg-white/10 backdrop-blur-sm text-white/85 text-[11px] font-medium border border-white/10'
              >
                {g}
              </span>
            ))}
            <span className='px-1.5 py-0.5 rounded border border-white/30 text-white/90 text-[10px] font-bold tracking-wider uppercase'>
              HD
            </span>
          </div>

          {/* 导演 / 主演影展级信息行 */}
          {meta.credits && (
            <p className='text-xs sm:text-sm text-white/65 line-clamp-1 max-w-lg'>
              {meta.credits}
            </p>
          )}

          {/* 旗舰 CTA 按钮组 */}
          <div className='flex items-center gap-3.5 pt-2'>
            <button
              onClick={handlePlay}
              className='group inline-flex items-center gap-2.5 px-7 sm:px-9 py-3 rounded-md bg-white text-black font-bold text-sm sm:text-base hover:bg-white/90 hover:scale-[1.03] active:scale-95 transition-all duration-200 shadow-[0_12px_32px_rgba(0,0,0,0.55)]'
            >
              <Play className='w-5 h-5 fill-black transition-transform group-hover:scale-110' />
              立即播放
            </button>
            <button
              onClick={handleQuickView}
              className='inline-flex items-center gap-2 px-5 sm:px-7 py-3 rounded-md bg-white/14 hover:bg-white/24 backdrop-blur-xl border border-white/20 text-white font-semibold text-sm sm:text-base hover:scale-[1.02] active:scale-95 transition-all duration-200'
            >
              <Info className='w-5 h-5' />
              影片详情
            </button>
          </div>
        </div>

        {/* 右下角：实时进度走时条 + 优雅毛玻璃翻页键 */}
        {count > 1 && (
          <div className='absolute right-5 sm:right-14 bottom-16 sm:bottom-24 flex items-center gap-3.5'>
            <div className='flex items-center gap-1.5'>
              {featured.map((item, idx) => {
                const isActive = idx === currentIdx;
                return (
                  <button
                    key={item.id + '-' + idx}
                    onClick={() => setActiveIdx(idx)}
                    aria-label={`切换到 ${item.title}`}
                    className={`relative h-1.5 rounded-full overflow-hidden transition-all duration-300 ${
                      isActive
                        ? 'w-11 bg-white/25'
                        : 'w-2.5 bg-white/30 hover:bg-white/65'
                    }`}
                  >
                    {isActive && (
                      <span
                        key={currentIdx + '-' + String(isPaused)}
                        className={`absolute inset-0 bg-[#E50914] rounded-full ${
                          isPaused ? '' : 'animate-hero-progress'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
            <div className='hidden sm:flex items-center gap-2 ml-1'>
              <button
                onClick={goPrev}
                aria-label='上一部'
                className='w-9 h-9 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center backdrop-blur-xl hover:scale-105 active:scale-95 transition-all'
              >
                <ChevronLeft className='w-4 h-4' />
              </button>
              <button
                onClick={goNext}
                aria-label='下一部'
                className='w-9 h-9 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center backdrop-blur-xl hover:scale-105 active:scale-95 transition-all'
              >
                <ChevronRight className='w-4 h-4' />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
