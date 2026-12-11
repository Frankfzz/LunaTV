'use client';

import { ChevronLeft, ChevronRight, Info, Play, Star } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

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

/**
 * 方案 A · Netflix 旗舰巨幕（Full-Bleed Editorial Cinema）
 * 全屏无割裂宽银幕剧照 + 丝滑暗角渐晕 + 左下角大标题 CTA + 右下角极简切换
 */
export default function HeroBanner({
  movies,
  tvShows,
  loading,
}: HeroBannerProps) {
  const router = useRouter();
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const featured = useMemo<HeroItem[]>(() => {
    const m = movies.slice(0, 4).map((item) => ({ ...item, kind: 'movie' as const }));
    const t = tvShows.slice(0, 3).map((item) => ({ ...item, kind: 'tv' as const }));
    const mixed: HeroItem[] = [];
    const maxLen = Math.max(m.length, t.length);
    for (let i = 0; i < maxLen; i++) {
      if (m[i]) mixed.push(m[i]);
      if (t[i]) mixed.push(t[i]);
    }
    return mixed.slice(0, 6);
  }, [movies, tvShows]);

  useEffect(() => {
    if (featured.length <= 1 || isPaused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % featured.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [featured.length, isPaused]);

  if (loading || featured.length === 0) {
    return (
      <div className='relative w-full h-[64vh] sm:h-[78vh] min-h-[460px] max-h-[780px] bg-[#141414] overflow-hidden'>
        <div className='absolute inset-0 cinema-shimmer opacity-35' />
        <div className='absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#141414] to-transparent' />
      </div>
    );
  }

  const count = featured.length;
  const currentIdx = activeIdx % count;
  const current = featured[currentIdx];
  const posterUrl = processImageUrl(current.poster);

  const handlePlay = () => {
    const params = new URLSearchParams({
      title: current.title,
      ...(current.year ? { year: current.year } : {}),
      stype: current.kind,
    });
    router.push(`/play?${params.toString()}`);
  };

  const handleSearch = () => {
    router.push(`/search?q=${encodeURIComponent(current.title)}`);
  };

  const goPrev = () => setActiveIdx((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % count);

  return (
    <section
      className='relative w-full h-[66vh] sm:h-[78vh] min-h-[480px] max-h-[780px] overflow-hidden select-none bg-[#141414]'
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* 全宽无缝电影巨幕背景：双层景深融合，彻底无接缝、无悬浮硬框 */}
      <div className='absolute inset-0 overflow-hidden'>
        {/* 底层宽域色彩氛围光晕 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-glow'}
          src={posterUrl}
          alt=''
          aria-hidden='true'
          className='w-full h-full object-cover object-center scale-125 blur-3xl opacity-55 saturate-150 animate-cinema-fade'
        />
        {/* 主视觉巨幕画幅（宽银幕黄金构图 + 柔和径向羽化） */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-main'}
          src={posterUrl}
          alt={current.title}
          className='absolute inset-0 w-full h-full object-cover object-[center_20%] opacity-75 sm:opacity-80 animate-cinema-fade'
          style={{
            maskImage:
              'radial-gradient(ellipse 90% 95% at 68% 42%, rgba(0,0,0,1) 35%, rgba(0,0,0,0.45) 72%, rgba(0,0,0,0.08) 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 90% 95% at 68% 42%, rgba(0,0,0,1) 35%, rgba(0,0,0,0.45) 72%, rgba(0,0,0,0.08) 100%)',
          }}
        />
        {/* 胶片微颗粒纹理，消除暗部色带 */}
        <div className='absolute inset-0 cinema-grain pointer-events-none' />
      </div>

      {/* 顶栏暗幕 + 左侧文字高可读渐晕 + 底部无缝融入正文 */}
      <div className='absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent' />
      <div className='absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/70 to-transparent sm:w-[78%]' />
      <div className='absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#f5f5f5] via-[#141414]/80 to-transparent dark:from-[#141414] dark:via-[#141414]/85 dark:to-transparent' />

      {/* 左下角电影级排版与操作区 */}
      <div className='relative z-10 h-full max-w-[1520px] mx-auto px-5 sm:px-10 lg:px-14 flex flex-col justify-end pb-16 sm:pb-24'>
        <div className='max-w-xl lg:max-w-2xl space-y-4'>
          {/* 红色精选角标 */}
          <div className='flex items-center gap-3'>
            <span className='inline-flex items-center px-2.5 py-0.5 rounded bg-[#E50914] text-white text-xs font-black tracking-widest uppercase shadow-[0_0_20px_rgba(229,9,20,0.55)]'>
              精选推荐
            </span>
            <span className='text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase text-white/75'>
              {current.kind === 'movie' ? '热门电影 · FILM' : '热播剧集 · SERIES'}
            </span>
          </div>

          {/* 超大电影主标题 */}
          <h1
            key={current.id + '-title'}
            className='text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.08] drop-shadow-[0_8px_32px_rgba(0,0,0,0.95)] line-clamp-2 animate-cinema-fade'
          >
            {current.title}
          </h1>

          {/* 元信息条 */}
          <div className='flex flex-wrap items-center gap-3 text-xs sm:text-sm font-semibold'>
            {current.rate && (
              <span className='inline-flex items-center gap-1 text-[#46d369] font-bold'>
                <Star className='w-3.5 h-3.5 fill-[#46d369]' />
                豆瓣 {current.rate}
              </span>
            )}
            {current.year && (
              <span className='text-white/80'>{current.year}</span>
            )}
            <span className='px-2 py-0.5 rounded border border-white/30 text-white/90 text-[11px] font-bold tracking-wider uppercase'>
              HD · 无广极速源
            </span>
          </div>

          {/* 旗舰 CTA 按钮组 */}
          <div className='flex items-center gap-3 pt-2'>
            <button
              onClick={handlePlay}
              className='inline-flex items-center gap-2.5 px-7 sm:px-9 py-3 rounded bg-white text-black font-bold text-sm sm:text-base hover:bg-white/85 active:scale-95 transition-all shadow-[0_10px_30px_rgba(0,0,0,0.5)]'
            >
              <Play className='w-5 h-5 fill-black' />
              立即播放
            </button>
            <button
              onClick={handleSearch}
              className='inline-flex items-center gap-2 px-5 sm:px-7 py-3 rounded bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white font-semibold text-sm sm:text-base active:scale-95 transition-all'
            >
              <Info className='w-5 h-5' />
              全部片源
            </button>
          </div>
        </div>

        {/* 右下角极简切片指示器 + 轻盈翻页键 */}
        {count > 1 && (
          <div className='absolute right-5 sm:right-12 lg:right-14 bottom-16 sm:bottom-24 flex items-center gap-3'>
            <div className='flex items-center gap-1.5'>
              {featured.map((item, idx) => (
                <button
                  key={item.id + '-' + idx}
                  onClick={() => setActiveIdx(idx)}
                  aria-label={`切换到 ${item.title}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === currentIdx
                      ? 'w-9 bg-[#E50914]'
                      : 'w-2.5 bg-white/35 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
            <div className='hidden sm:flex items-center gap-1.5 ml-2'>
              <button
                onClick={goPrev}
                aria-label='上一部'
                className='w-8 h-8 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center backdrop-blur-md transition-colors'
              >
                <ChevronLeft className='w-4 h-4' />
              </button>
              <button
                onClick={goNext}
                aria-label='下一部'
                className='w-8 h-8 rounded-full bg-black/45 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center backdrop-blur-md transition-colors'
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
