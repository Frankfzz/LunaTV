'use client';

import he from 'he';
import { Info, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';

import { openQuickView } from '@/lib/cinema-events';
import { getPosterCardUrl } from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';
import { processImageUrl } from '@/lib/utils';
import { useCinemaTilt } from '@/hooks/useCinemaTilt';

import ScrollableRow from '@/components/ScrollableRow';

interface Top10RowProps {
  title: string;
  items: DoubanItem[];
  type: 'movie' | 'tv';
  loading?: boolean;
}

function Top10Card({
  item,
  rank,
  type,
}: {
  item: DoubanItem;
  rank: number;
  type: 'movie' | 'tv';
}) {
  const router = useRouter();
  const decodedTitle = he.decode(item.title || '');
  const tilt = useCinemaTilt<HTMLDivElement>({
    maxTilt: 8,
    scale: 1.045,
    liftY: -6,
  });

  return (
    <div
      onClick={() => {
        const params = new URLSearchParams({
          title: decodedTitle,
          ...(item.year ? { year: item.year } : {}),
          stype: type,
        });
        router.push(`/play?${params.toString()}`);
      }}
      className='group relative flex items-end flex-shrink-0 w-[195px] sm:w-[275px] cursor-pointer hover:z-20'
    >
      {/* 网飞标志性巨型空心描边排行数字（与海报反向景深微移） */}
      <svg
        viewBox={rank >= 10 ? '0 0 135 150' : '0 0 95 150'}
        className={`${
          rank >= 10 ? 'w-[76px] sm:w-[104px]' : 'w-[58px] sm:w-[82px]'
        } h-[115px] sm:h-[168px] flex-shrink-0 select-none pointer-events-none -mr-4 sm:-mr-5 z-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-1.5`}
      >
        <text
          x='50%'
          y='132'
          textAnchor='middle'
          fontSize='142'
          fontWeight='900'
          fontFamily='system-ui, -apple-system, sans-serif'
          fill='#141414'
          stroke='#6b6b6b'
          strokeWidth='4.5'
          className='transition-colors duration-300 group-hover:stroke-[#E50914]'
        >
          {rank}
        </text>
      </svg>

      {/* Apple TV+ 3D 物理倾角海报卡片 */}
      <div
        ref={tilt.ref}
        onMouseEnter={tilt.onMouseEnter}
        onMouseMove={tilt.onMouseMove}
        onMouseLeave={tilt.onMouseLeave}
        className='cinema-3d-card relative z-10 flex-1 aspect-[2/3] rounded-lg overflow-hidden bg-[#1f1f1f] shadow-[0_14px_34px_rgba(0,0,0,0.7)] ring-1 ring-white/10 group-hover:ring-white/30 group-hover:shadow-[0_26px_54px_rgba(0,0,0,0.92)]'
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={processImageUrl(getPosterCardUrl(item.poster))}
          alt={decodedTitle}
          loading='lazy'
          decoding='async'
          referrerPolicy='no-referrer'
          className='w-full h-full object-cover'
        />

        {/* 顶部极细玻璃高光边 + 跟随光标的镜面扫光 */}
        <div className='pointer-events-none absolute inset-x-0 top-0 h-px z-10 bg-gradient-to-r from-transparent via-white/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300' />
        <div className='cinema-3d-glare absolute inset-0 z-10' />

        {/* 评分微标 */}
        {item.rate && (
          <div className='absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-md text-[#f5c518] text-[10px] font-bold border border-white/10'>
            ★ {item.rate}
          </div>
        )}

        {/* 悬停播放遮罩（多层 Z 轴浮出） */}
        <div className='absolute inset-0 z-20 bg-gradient-to-t from-black/90 via-black/25 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-250 flex flex-col justify-between p-2.5'>
          <div className='flex items-start justify-between'>
            <button
              type='button'
              title='影片详情'
              aria-label={`查看 ${decodedTitle} 详情`}
              onClick={(e) => {
                e.stopPropagation();
                openQuickView({
                  id: item.id,
                  kind: type,
                  title: decodedTitle,
                  poster: item.poster,
                  rate: item.rate,
                  year: item.year,
                  subtitle: item.subtitle,
                });
              }}
              className='w-7 h-7 rounded-full bg-black/70 hover:bg-[#E50914] text-white flex items-center justify-center border border-white/15 backdrop-blur-md transition-all hover:scale-110'
            >
              <Info className='w-3.5 h-3.5' />
            </button>
          </div>
          <div className='cinema-3d-z-md flex items-center justify-center'>
            <div className='w-10 h-10 rounded-full bg-white/95 text-black flex items-center justify-center shadow-[0_12px_28px_rgba(0,0,0,0.8)] transition-transform duration-300 group-hover:scale-110'>
              <Play className='w-4 h-4 fill-black ml-0.5' />
            </div>
          </div>
          <p className='text-xs font-bold text-white truncate'>
            {decodedTitle}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function Top10Row({
  title,
  items,
  type,
  loading = false,
}: Top10RowProps) {
  const top10 = items.slice(0, 10);

  if (!loading && top10.length === 0) return null;

  return (
    <section className='mb-10'>
      <ScrollableRow
        headerLeft={
          <div className='flex items-center gap-2.5'>
            <span className='inline-flex items-center px-2 py-0.5 rounded-[3px] bg-[#E50914] text-white text-[11px] font-black tracking-widest uppercase'>
              TOP 10
            </span>
            <h2 className='text-lg sm:text-xl font-bold tracking-tight text-gray-900 dark:text-white'>
              {title}
            </h2>
          </div>
        }
      >
        {loading
          ? Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className='flex items-end flex-shrink-0 w-[195px] sm:w-[275px]'
              >
                <div className='w-16 sm:w-20 h-32 sm:h-44 cinema-shimmer rounded opacity-50' />
                <div className='flex-1 aspect-[2/3] -ml-4 rounded-md cinema-shimmer' />
              </div>
            ))
          : top10.map((item, idx) => (
              <Top10Card
                key={item.id + '-' + idx}
                item={item}
                rank={idx + 1}
                type={type}
              />
            ))}
      </ScrollableRow>
    </section>
  );
}
