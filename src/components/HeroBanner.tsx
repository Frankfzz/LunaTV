'use client';

import { Info, Play, Star } from 'lucide-react';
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

  const featured = useMemo<HeroItem[]>(() => {
    const m = movies.slice(0, 4).map((item) => ({ ...item, kind: 'movie' as const }));
    const t = tvShows.slice(0, 3).map((item) => ({ ...item, kind: 'tv' as const }));
    // Interleave movies and tv shows for variety
    const mixed: HeroItem[] = [];
    const maxLen = Math.max(m.length, t.length);
    for (let i = 0; i < maxLen; i++) {
      if (m[i]) mixed.push(m[i]);
      if (t[i]) mixed.push(t[i]);
    }
    return mixed.slice(0, 6);
  }, [movies, tvShows]);

  useEffect(() => {
    if (featured.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % featured.length);
    }, 8000);
    return () => clearInterval(timer);
  }, [featured.length]);

  if (loading || featured.length === 0) {
    return (
      <div className='relative w-full h-[54vh] min-h-[380px] max-h-[600px] bg-[#1a1a1a] animate-pulse overflow-hidden'>
        <div className='absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/40 to-transparent' />
      </div>
    );
  }

  const current = featured[activeIdx % featured.length];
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

  return (
    <section className='relative w-full h-[58vh] sm:h-[68vh] min-h-[400px] max-h-[680px] overflow-hidden select-none bg-[#141414]'>
      {/* 沉浸式环境模糊背景 */}
      <div className='absolute inset-0 transition-opacity duration-700'>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-bg'}
          src={posterUrl}
          alt={current.title}
          className='w-full h-full object-cover object-center scale-110 blur-2xl opacity-55 transition-all duration-1000'
        />
      </div>

      {/* 右侧高清主海报融合层 */}
      <div className='hidden sm:block absolute right-0 top-0 bottom-0 w-[62%] lg:w-[55%] overflow-hidden'>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-hero'}
          src={posterUrl}
          alt={current.title}
          className='w-full h-full object-cover object-top opacity-90 transition-all duration-700'
        />
        <div className='absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/40 to-transparent' />
      </div>

      {/* 移动端背景图 */}
      <div className='sm:hidden absolute inset-0'>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={current.id + '-mob'}
          src={posterUrl}
          alt={current.title}
          className='w-full h-full object-cover object-top opacity-75'
        />
      </div>

      {/* 网飞经典暗角 + 底部无缝融入正文的渐变遮罩 */}
      <div className='absolute inset-0 bg-gradient-to-t from-[#f5f5f5] via-[#141414]/45 to-black/30 dark:from-[#141414] dark:via-[#141414]/45 dark:to-black/30' />
      <div className='absolute inset-0 bg-gradient-to-r from-black/85 via-black/45 to-transparent' />

      {/* 左侧电影级信息区 */}
      <div className='relative z-10 h-full max-w-[95%] mx-auto px-4 sm:px-10 flex flex-col justify-end pb-14 sm:pb-24'>
        <div className='max-w-xl space-y-3 sm:space-y-4'>
          {/* 红色品牌角标 + 元信息 */}
          <div className='flex items-center gap-2.5 text-xs sm:text-sm font-semibold tracking-wider'>
            <span className='inline-flex items-center px-2 py-0.5 rounded bg-[#E50914] text-white uppercase tracking-widest text-[11px] font-black shadow'>
              今日精选
            </span>
            <span className='text-white/85'>
              {current.kind === 'movie' ? '热门电影' : '热播剧集'}
            </span>
            {current.rate && (
              <span className='inline-flex items-center gap-1 text-[#46d369] font-bold'>
                <Star className='w-3.5 h-3.5 fill-[#46d369]' />
                豆瓣 {current.rate}
              </span>
            )}
            {current.year && (
              <span className='px-1.5 py-0.5 rounded border border-white/30 text-white/80 text-xs'>
                {current.year}
              </span>
            )}
          </div>

          {/* 影片标题 */}
          <h1 className='text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-tight drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] line-clamp-2'>
            {current.title}
          </h1>

          {/* 操作按钮组（网飞经典高对比白按钮 + 半透明灰按钮） */}
          <div className='flex items-center gap-3 pt-2'>
            <button
              onClick={handlePlay}
              className='inline-flex items-center gap-2 px-6 sm:px-8 py-2.5 sm:py-3 rounded bg-white text-black font-bold text-sm sm:text-base hover:bg-white/85 active:scale-95 transition-all shadow-lg'
            >
              <Play className='w-5 h-5 fill-black' />
              立即播放
            </button>
            <button
              onClick={handleSearch}
              className='inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded bg-[#6d6d6e]/70 hover:bg-[#6d6d6e]/50 backdrop-blur-md text-white font-semibold text-sm sm:text-base active:scale-95 transition-all'
            >
              <Info className='w-5 h-5' />
              全部片源
            </button>
          </div>
        </div>

        {/* 右下角轮播切换指示条 */}
        {featured.length > 1 && (
          <div className='absolute right-4 sm:right-12 bottom-16 sm:bottom-24 flex items-center gap-2'>
            {featured.map((item, idx) => (
              <button
                key={item.id + idx}
                onClick={() => setActiveIdx(idx)}
                aria-label={`切换到 ${item.title}`}
                className={`h-1 rounded-full transition-all duration-300 ${
                  idx === activeIdx
                    ? 'w-8 bg-[#E50914]'
                    : 'w-3 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
