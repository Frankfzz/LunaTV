'use client';

import he from 'he';
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Play,
  Shuffle,
  Star,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useMemo, useRef, useState } from 'react';

import { openQuickView, QuickViewPayload } from '@/lib/cinema-events';
import { upgradeDoubanImageToHD } from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';

interface ShowcaseItem extends DoubanItem {
  kind: 'movie' | 'tv';
}

interface CoverFlowShowcaseProps {
  topRatedMovies: DoubanItem[];
  hotMovies: DoubanItem[];
  hotTvShows: DoubanItem[];
  loading: boolean;
}

/**
 * 暗黑私人影院 3D 蓝光选片廊（Apple Cover Flow 立体弧形透视 + 聚光灯 + 镜面地面倒影）
 */
export default function CoverFlowShowcase({
  topRatedMovies,
  hotMovies,
  hotTvShows,
  loading,
}: CoverFlowShowcaseProps) {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const [isRolling, setIsRolling] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // 精选高分电影 + 热门剧集组成 11 部立体蓝光片库（去重）
  const items = useMemo<ShowcaseItem[]>(() => {
    const seen = new Set<string>();
    const result: ShowcaseItem[] = [];

    const pushUnique = (
      list: DoubanItem[],
      kind: 'movie' | 'tv',
      limit: number
    ) => {
      let added = 0;
      for (const item of list) {
        if (!item?.id || !item?.poster || seen.has(item.id)) continue;
        seen.add(item.id);
        result.push({ ...item, kind });
        added += 1;
        if (added >= limit) break;
      }
    };

    pushUnique(topRatedMovies, 'movie', 6);
    pushUnique(hotMovies, 'movie', 3);
    pushUnique(hotTvShows, 'tv', 2);
    return result.slice(0, 11);
  }, [topRatedMovies, hotMovies, hotTvShows]);

  const quickViewPool = useMemo<QuickViewPayload[]>(
    () =>
      items.map((item) => ({
        id: item.id,
        kind: item.kind,
        title: he.decode(item.title || ''),
        poster: item.poster,
        rate: item.rate,
        year: item.year,
        subtitle: item.subtitle,
      })),
    [items]
  );

  const count = items.length;
  const safeIdx = count > 0 ? ((activeIndex % count) + count) % count : 0;

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const goNext = useCallback(() => {
    if (count <= 1) return;
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  // 丝滑“抽蓝光碟”随机选片动效
  const handleShuffle = useCallback(() => {
    if (count <= 2 || isRolling) return;
    setIsRolling(true);
    const steps = 4;
    let target = Math.floor(Math.random() * count);
    if (target === safeIdx) {
      target = (target + 2) % count;
    }

    let step = 0;
    const tick = () => {
      step += 1;
      if (step < steps) {
        setActiveIndex((prev) => (prev + 1) % count);
        setTimeout(tick, 95 + step * 35);
      } else {
        setActiveIndex(target);
        setIsRolling(false);
      }
    };
    tick();
  }, [count, isRolling, safeIdx]);

  if (loading) {
    return (
      <section className='mb-12'>
        <div className='rounded-2xl bg-[#111114] border border-white/[0.07] h-[440px] sm:h-[510px] cinema-shimmer opacity-40' />
      </section>
    );
  }

  if (count < 3) return null;

  const active = items[safeIdx];
  const activeTitle = he.decode(active.title || '');
  const activePoster = processImageUrl(upgradeDoubanImageToHD(active.poster));

  const handlePlay = (item: ShowcaseItem) => {
    const title = he.decode(item.title || '');
    const params = new URLSearchParams({
      title,
      ...(item.year ? { year: item.year } : {}),
      stype: item.kind,
    });
    router.push(`/play?${params.toString()}`);
  };

  const handleOpenDetail = (item: ShowcaseItem) => {
    openQuickView({
      id: item.id,
      kind: item.kind,
      title: he.decode(item.title || ''),
      poster: item.poster,
      rate: item.rate,
      year: item.year,
      subtitle: item.subtitle,
      rerollPool: quickViewPool,
    });
  };

  // 计算环形最短有符号偏移量（确保左右两侧对称无限循环）
  const getRelativeOffset = (index: number) => {
    let diff = index - safeIdx;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    return diff;
  };

  return (
    <section
      className='mb-12 select-none'
      tabIndex={0}
      aria-label='影院蓝光 3D 精选画廊'
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goPrev();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goNext();
        }
      }}
    >
      <div className='relative rounded-2xl overflow-hidden bg-[#101013] border border-black/[0.08] dark:border-white/[0.08] shadow-[0_28px_90px_rgba(0,0,0,0.65)] px-4 sm:px-8 pt-6 pb-7 sm:py-8'>
        {/* 动态主片环境氛围光晕 */}
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 overflow-hidden'
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={active.id + '-aura'}
            src={activePoster}
            alt=''
            referrerPolicy='no-referrer'
            className='w-full h-full object-cover scale-150 blur-[90px] opacity-25 saturate-150 transition-all duration-700'
          />
          {/* 顶部影院画廊聚光灯锥 */}
          <div
            className='absolute inset-0'
            style={{
              background:
                'radial-gradient(ellipse 58% 52% at 50% 0%, rgba(255,255,255,0.11) 0%, rgba(16,16,19,0.55) 56%, rgba(16,16,19,0.96) 100%)',
            }}
          />
          <div className='absolute inset-0 cinema-grain' />
        </div>

        {/* 顶部极细玻璃高光边 */}
        <div className='pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent z-20' />

        {/* 标题与控制栏 */}
        <div className='relative z-20 flex items-center justify-between gap-3 mb-4 sm:mb-6'>
          <div className='flex items-center gap-2.5'>
            <span className='w-1 h-5 rounded-full bg-[#E50914]' />
            <div>
              <div className='flex items-center gap-2'>
                <h2 className='text-lg sm:text-xl font-bold tracking-tight text-white'>
                  影院蓝光精选廊
                </h2>
                <span className='hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/10 text-[10px] font-bold tracking-[0.18em] text-white/60 uppercase'>
                  3D STAGE
                </span>
              </div>
            </div>
          </div>

          <div className='flex items-center gap-2'>
            <button
              type='button'
              onClick={handleShuffle}
              disabled={isRolling}
              className='inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E50914]/15 hover:bg-[#E50914] border border-[#E50914]/35 hover:border-[#E50914] text-white/90 hover:text-white text-xs font-semibold transition-all duration-200 active:scale-95 disabled:opacity-60'
            >
              <Shuffle
                className={`w-3.5 h-3.5 ${isRolling ? 'animate-spin' : ''}`}
              />
              <span>今晚看什么</span>
            </button>
            <div className='hidden sm:flex items-center gap-1.5 ml-1'>
              <button
                type='button'
                onClick={goPrev}
                aria-label='上一部蓝光精选'
                className='w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.18] border border-white/12 text-white flex items-center justify-center transition-all hover:scale-105 active:scale-95'
              >
                <ChevronLeft className='w-4 h-4' />
              </button>
              <button
                type='button'
                onClick={goNext}
                aria-label='下一部蓝光精选'
                className='w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/[0.18] border border-white/12 text-white flex items-center justify-center transition-all hover:scale-105 active:scale-95'
              >
                <ChevronRight className='w-4 h-4' />
              </button>
            </div>
          </div>
        </div>

        {/* 3D 透视弧形蓝光展台 */}
        <div
          className='relative z-10 h-[270px] sm:h-[345px] flex items-center justify-center overflow-visible'
          style={{
            perspective: '1350px',
            transformStyle: 'preserve-3d',
          }}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0].clientX;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null) return;
            const delta = e.changedTouches[0].clientX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (delta > 36) goPrev();
            else if (delta < -36) goNext();
          }}
        >
          {/* 底部黑曜石画廊镜面地平线 */}
          <div className='pointer-events-none absolute inset-x-10 bottom-3 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent' />

          {items.map((item, idx) => {
            const offset = getRelativeOffset(idx);
            const abs = Math.abs(offset);
            if (abs > 3) return null;

            const isCenter = offset === 0;
            const sign = offset === 0 ? 0 : offset > 0 ? 1 : -1;
            const posterUrl = processImageUrl(
              upgradeDoubanImageToHD(item.poster)
            );
            const decodedTitle = he.decode(item.title || '');

            // 响应式横向位移（clamp 自适应手机与宽屏桌面黄金透视比例）
            const txExpr =
              abs === 0
                ? '0px'
                : abs === 1
                ? `calc(${sign} * clamp(104px, 23vw, 182px))`
                : abs === 2
                ? `calc(${sign} * clamp(176px, 39vw, 298px))`
                : `calc(${sign} * clamp(230px, 51vw, 400px))`;
            const tz = isCenter ? 90 : -(abs * 105);
            const rotY = isCenter
              ? 0
              : -sign * Math.min(48, 32 + (abs - 1) * 8);
            const scale = isCenter
              ? 1.04
              : Math.max(0.72, 0.9 - (abs - 1) * 0.08);
            const opacity = isCenter
              ? 1
              : Math.max(0.24, 0.84 - (abs - 1) * 0.25);
            const brightness = isCenter
              ? 1
              : Math.max(0.42, 0.78 - (abs - 1) * 0.16);

            return (
              <div
                key={item.id}
                onClick={() => {
                  if (isCenter) {
                    handleOpenDetail(item);
                  } else {
                    setActiveIndex(idx);
                  }
                }}
                className='group absolute top-1/2 left-1/2 w-[144px] sm:w-[186px] cursor-pointer transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
                style={{
                  zIndex: 30 - abs * 5,
                  opacity,
                  transform: `translate(-50%, -56%) translate3d(${txExpr}, 0px, ${tz}px) rotateY(${rotY}deg) scale(${scale})`,
                  filter: `brightness(${brightness})`,
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* 海报本体 */}
                <div
                  className={`relative aspect-[2/3] w-full rounded-xl overflow-hidden bg-[#1b1b1f] transition-all duration-300 ${
                    isCenter
                      ? 'ring-1 ring-white/35 shadow-[0_28px_70px_rgba(0,0,0,0.92),0_0_40px_rgba(229,9,20,0.16)]'
                      : 'ring-1 ring-white/12 shadow-[0_18px_45px_rgba(0,0,0,0.8)] hover:ring-white/30'
                  }`}
                >
                  {/* 顶部玻璃高光边 */}
                  <div className='pointer-events-none absolute inset-x-0 top-0 h-px z-20 bg-gradient-to-r from-transparent via-white/55 to-transparent' />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl}
                    alt={decodedTitle}
                    loading='lazy'
                    referrerPolicy='no-referrer'
                    className='w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]'
                  />

                  {item.rate && (
                    <span className='absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-md text-[#f5c518] text-[10px] font-bold border border-white/15'>
                      ★ {item.rate}
                    </span>
                  )}

                  {isCenter && (
                    <div className='absolute inset-0 z-10 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center'>
                      <span className='px-3 py-1.5 rounded-full bg-black/75 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white'>
                        查看影展详情
                      </span>
                    </div>
                  )}
                </div>

                {/* 仅在主位及近邻两侧渲染精致的黑曜石镜面地面倒影 */}
                {abs <= 1 && (
                  <div
                    aria-hidden='true'
                    className='cinema-reflection-mask pointer-events-none mt-1.5 w-full h-10 sm:h-14 overflow-hidden rounded-xl opacity-45'
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={posterUrl}
                      alt=''
                      referrerPolicy='no-referrer'
                      className='w-full aspect-[2/3] object-cover -scale-y-100 blur-[1.5px]'
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 底部当前选中主片信息与行动坞 */}
        <div
          key={active.id + '-meta'}
          className='relative z-20 mt-2 flex flex-col items-center text-center space-y-3 animate-cinema-fade'
        >
          <div className='space-y-1 max-w-xl'>
            <div className='flex items-center justify-center gap-2.5 flex-wrap'>
              <h3 className='text-xl sm:text-2xl font-black text-white tracking-tight'>
                {activeTitle}
              </h3>
              {active.rate && (
                <span className='inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#46d369]'>
                  <Star className='w-3.5 h-3.5 fill-[#46d369]' />
                  豆瓣 {active.rate}
                </span>
              )}
              {active.year && (
                <span className='text-xs sm:text-sm text-white/55 font-medium'>
                  {active.year}
                </span>
              )}
            </div>
            {active.subtitle && (
              <p className='text-xs text-white/50 line-clamp-1 px-4'>
                {active.subtitle}
              </p>
            )}
          </div>

          <div className='flex items-center justify-center gap-3 pt-0.5'>
            <button
              type='button'
              onClick={() => handlePlay(active)}
              className='group inline-flex items-center gap-2 px-6 py-2.5 rounded-md bg-white text-black font-bold text-xs sm:text-sm hover:bg-white/90 hover:scale-[1.03] active:scale-95 transition-all shadow-[0_10px_28px_rgba(0,0,0,0.6)]'
            >
              <Play className='w-4 h-4 fill-black transition-transform group-hover:scale-110' />
              立即播放
            </button>
            <button
              type='button'
              onClick={() => handleOpenDetail(active)}
              className='inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-md bg-white/[0.1] hover:bg-white/[0.2] border border-white/15 text-white font-semibold text-xs sm:text-sm backdrop-blur-xl transition-all active:scale-95'
            >
              <Info className='w-4 h-4' />
              影片详情
            </button>
          </div>

          {/* 极简圆点定位器 */}
          <div className='flex items-center gap-1.5 pt-1'>
            {items.map((it, idx) => (
              <button
                key={it.id}
                type='button'
                aria-label={`切换到 ${he.decode(it.title || '')}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === safeIdx
                    ? 'w-6 bg-[#E50914]'
                    : 'w-1.5 bg-white/25 hover:bg-white/55'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
