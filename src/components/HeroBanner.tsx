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
    }, 7500);
    return () => clearInterval(timer);
  }, [featured.length, isPaused]);

  if (loading || featured.length === 0) {
    return (
      <div className='relative w-full h-[64vh] sm:h-[76vh] min-h-[460px] max-h-[760px] bg-[#141414] overflow-hidden'>
        <div className='absolute inset-0 cinema-shimmer opacity-40' />
        <div className='absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#141414] to-transparent' />
      </div>
    );
  }

  const count = featured.length;
  const currentIdx = activeIdx % count;
  const current = featured[currentIdx];
  const nextItem = featured[(currentIdx + 1) % count];
  const prevItem = featured[(currentIdx - 1 + count) % count];

  const posterUrl = processImageUrl(current.poster);
  const nextPosterUrl = processImageUrl(nextItem.poster);
  const prevPosterUrl = processImageUrl(prevItem.poster);

  const handlePlay = (item: HeroItem = current) => {
    const params = new URLSearchParams({
      title: item.title,
      ...(item.year ? { year: item.year } : {}),
      stype: item.kind,
    });
    router.push(`/play?${params.toString()}`);
  };

  const handleSearch = (item: HeroItem = current) => {
    router.push(`/search?q=${encodeURIComponent(item.title)}`);
  };

  const goPrev = () => setActiveIdx((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % count);

  return (
    <section
      className='relative w-full h-[64vh] sm:h-[76vh] min-h-[460px] max-h-[760px] overflow-hidden select-none bg-[#141414]'
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* 全宽无缝影院氛围背景（彻底消除任何拼接线） */}
      <div className='absolute inset-0 overflow-hidden'>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-ambient'}
          src={posterUrl}
          alt=''
          aria-hidden='true'
          className='w-full h-full object-cover object-center scale-125 blur-3xl opacity-50 saturate-150 animate-cinema-fade'
        />
        {/* 移动端清晰背景层 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-mobile-bg'}
          src={posterUrl}
          alt={current.title}
          className='sm:hidden absolute inset-0 w-full h-full object-cover object-top opacity-75 animate-cinema-fade'
        />
        {/* 胶片微颗粒质感层，消除暗部色带 */}
        <div className='absolute inset-0 cinema-grain pointer-events-none' />
      </div>

      {/* 多层影院级无缝渐晕：顶栏暗角 + 左侧文字可读渐变 + 底部无缝融入 #141414 */}
      <div className='absolute inset-0 bg-gradient-to-b from-black/70 via-transparent to-transparent h-32' />
      <div className='absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/65 to-transparent sm:w-[75%]' />
      <div className='absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#f5f5f5] via-[#141414]/75 to-transparent dark:from-[#141414] dark:via-[#141414]/80 dark:to-transparent' />

      {/* 主舞台内容 */}
      <div className='relative z-10 h-full max-w-[1440px] mx-auto px-5 sm:px-10 lg:px-14 flex items-end sm:items-center justify-between gap-8 pb-16 sm:pb-10 pt-16'>
        {/* 左侧：网飞风格片头信息与 CTA */}
        <div className='max-w-xl lg:max-w-2xl space-y-4 sm:space-y-5'>
          {/* 网飞 N 标识 + 分类 */}
          <div className='flex items-center gap-2.5'>
            <span className='inline-flex items-center justify-center w-6 h-7 rounded-sm bg-[#E50914] text-white font-black text-base tracking-tighter shadow-[0_0_20px_rgba(229,9,20,0.6)]'>
              L
            </span>
            <span className='text-xs sm:text-sm font-bold tracking-[0.28em] uppercase text-white/85'>
              {current.kind === 'movie' ? '精选电影 · FILM' : '热播剧集 · SERIES'}
            </span>
          </div>

          {/* 影片主标题 */}
          <h1
            key={current.id + '-title'}
            className='text-4xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.08] drop-shadow-[0_6px_28px_rgba(0,0,0,0.92)] line-clamp-2 animate-cinema-fade'
          >
            {current.title}
          </h1>

          {/* 元信息条：匹配度/豆瓣评分 + 年份 + 画质徽章 */}
          <div className='flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs sm:text-sm font-semibold'>
            {current.rate && (
              <span className='inline-flex items-center gap-1 text-[#46d369] font-bold'>
                <Star className='w-3.5 h-3.5 fill-[#46d369]' />
                豆瓣 {current.rate} 分
              </span>
            )}
            {current.year && (
              <span className='text-white/80'>{current.year}</span>
            )}
            <span className='px-1.5 py-0.5 rounded-[3px] border border-white/35 text-white/90 text-[10px] tracking-wider font-bold uppercase'>
              HD
            </span>
            <span className='px-1.5 py-0.5 rounded-[3px] bg-white/10 text-white/85 text-[11px]'>
              多源秒播
            </span>
          </div>

          {/* 按钮组 */}
          <div className='flex items-center gap-3 pt-1'>
            <button
              onClick={() => handlePlay(current)}
              className='inline-flex items-center gap-2.5 px-6 sm:px-8 py-2.5 sm:py-3 rounded-[4px] bg-white text-black font-bold text-sm sm:text-base hover:bg-white/80 active:scale-95 transition-all shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
            >
              <Play className='w-5 h-5 fill-black' />
              立即播放
            </button>
            <button
              onClick={() => handleSearch(current)}
              className='inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-[4px] bg-[#6d6d6e]/70 hover:bg-[#6d6d6e]/50 backdrop-blur-md text-white font-semibold text-sm sm:text-base active:scale-95 transition-all'
            >
              <Info className='w-5 h-5' />
              全部片源
            </button>
          </div>

          {/* 桌面端：可点击的迷你海报切换条 */}
          {count > 1 && (
            <div className='hidden sm:flex items-center gap-2.5 pt-4'>
              <button
                onClick={goPrev}
                aria-label='上一部'
                className='w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors backdrop-blur-sm'
              >
                <ChevronLeft className='w-4 h-4' />
              </button>
              <div className='flex items-center gap-2'>
                {featured.map((item, idx) => {
                  const isActive = idx === currentIdx;
                  return (
                    <button
                      key={item.id + idx}
                      onClick={() => setActiveIdx(idx)}
                      title={item.title}
                      className={`group relative overflow-hidden rounded transition-all duration-300 ${
                        isActive
                          ? 'w-14 h-9 ring-2 ring-[#E50914] scale-105 opacity-100 shadow-lg'
                          : 'w-11 h-7 opacity-45 hover:opacity-85'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={processImageUrl(item.poster)}
                        alt={item.title}
                        className='w-full h-full object-cover object-top'
                      />
                    </button>
                  );
                })}
              </div>
              <button
                onClick={goNext}
                aria-label='下一部'
                className='w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 text-white flex items-center justify-center transition-colors backdrop-blur-sm'
              >
                <ChevronRight className='w-4 h-4' />
              </button>
            </div>
          )}
        </div>

        {/* 右侧：桌面端 3D 立体影院海报展台（完整 2:3 比例，绝不裁脸） */}
        <div className='hidden sm:flex relative items-center justify-center pr-4 lg:pr-10 flex-shrink-0'>
          {/* 左侧若隐若现的上一部海报 */}
          {count > 2 && (
            <button
              onClick={goPrev}
              aria-label={`切换到 ${prevItem.title}`}
              className='hidden lg:block w-[145px] aspect-[2/3] -mr-14 rounded-lg overflow-hidden opacity-35 hover:opacity-60 -rotate-6 scale-90 transition-all duration-500 shadow-2xl ring-1 ring-white/10'
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={prevPosterUrl}
                alt={prevItem.title}
                className='w-full h-full object-cover'
              />
            </button>
          )}

          {/* 主海报卡片（顶部极细玻璃高光边） */}
          <div
            onClick={() => handlePlay(current)}
            className='group relative z-20 w-[200px] md:w-[225px] lg:w-[258px] aspect-[2/3] rounded-xl overflow-hidden cursor-pointer shadow-[0_32px_80px_rgba(0,0,0,0.92)] ring-1 ring-white/20 hover:ring-white/45 transition-all duration-500 hover:scale-[1.03]'
          >
            <div className='pointer-events-none absolute inset-x-0 top-0 h-px z-30 bg-gradient-to-r from-transparent via-white/60 to-transparent' />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={current.id + '-card'}
              src={posterUrl}
              alt={current.title}
              className='w-full h-full object-cover animate-cinema-fade transition-transform duration-700 group-hover:scale-105'
            />
            <div className='absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center'>
              <div className='w-14 h-14 rounded-full bg-[#E50914] text-white flex items-center justify-center shadow-2xl scale-90 group-hover:scale-100 transition-transform'>
                <Play className='w-6 h-6 fill-white ml-0.5' />
              </div>
            </div>
          </div>

          {/* 右侧若隐若现的下一部海报 */}
          {count > 1 && (
            <button
              onClick={goNext}
              aria-label={`切换到 ${nextItem.title}`}
              className='w-[140px] lg:w-[155px] aspect-[2/3] -ml-12 rounded-lg overflow-hidden opacity-45 hover:opacity-75 rotate-6 scale-90 transition-all duration-500 shadow-2xl ring-1 ring-white/10'
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={nextPosterUrl}
                alt={nextItem.title}
                className='w-full h-full object-cover'
              />
            </button>
          )}
        </div>
      </div>

      {/* 移动端底部指示条 */}
      {count > 1 && (
        <div className='sm:hidden absolute right-5 bottom-16 z-20 flex items-center gap-1.5'>
          {featured.map((item, idx) => (
            <button
              key={item.id + '-m-' + idx}
              onClick={() => setActiveIdx(idx)}
              aria-label={`切换到 ${item.title}`}
              className={`h-1 rounded-full transition-all duration-300 ${
                idx === currentIdx ? 'w-6 bg-[#E50914]' : 'w-2 bg-white/40'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
