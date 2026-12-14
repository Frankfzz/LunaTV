'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';

import { openSpotlightSearch } from '@/lib/cinema-events';

import { useSite } from './SiteProvider';

export default function CinemaFooter() {
  const { siteName } = useSite();

  return (
    <footer className='mt-14 pt-10 pb-8 border-t border-black/[0.06] dark:border-white/[0.07]'>
      <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-6'>
        {/* 左侧品牌印记 */}
        <div className='space-y-1.5'>
          <div className='flex items-center gap-2.5'>
            <span className='text-lg font-black tracking-[0.1em] uppercase text-[#E50914]'>
              {siteName}
            </span>
            <span className='text-[10px] font-semibold tracking-[0.22em] uppercase text-gray-400 dark:text-white/35'>
              PRIVATE CINEMA
            </span>
          </div>
          <p className='text-xs text-gray-500 dark:text-white/40 max-w-md leading-relaxed'>
            实时聚合多路高清无广片源与豆瓣影展资料，云端同步跨设备观影进度。
          </p>
        </div>

        {/* 右侧快速导航 + Spotlight 入口 */}
        <div className='flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium text-gray-500 dark:text-white/50'>
          <Link
            href='/douban?type=movie&primary=豆瓣高分'
            className='hover:text-gray-900 dark:hover:text-white transition-colors'
          >
            豆瓣高分
          </Link>
          <Link
            href='/douban?type=movie'
            className='hover:text-gray-900 dark:hover:text-white transition-colors'
          >
            热门电影
          </Link>
          <Link
            href='/douban?type=tv'
            className='hover:text-gray-900 dark:hover:text-white transition-colors'
          >
            热播剧集
          </Link>
          <Link
            href='/douban?type=anime'
            className='hover:text-gray-900 dark:hover:text-white transition-colors'
          >
            新番放送
          </Link>
          <Link
            href='/?tab=favorites'
            className='hover:text-gray-900 dark:hover:text-white transition-colors'
          >
            我的片单
          </Link>
          <button
            type='button'
            onClick={openSpotlightSearch}
            className='inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.04] dark:bg-white/[0.06] hover:bg-black/[0.08] dark:hover:bg-white/[0.12] border border-black/[0.06] dark:border-white/[0.08] text-gray-700 dark:text-white/75 hover:text-gray-900 dark:hover:text-white transition-colors'
          >
            <Search className='w-3 h-3' />
            <span>速搜</span>
            <kbd className='text-[10px] font-mono opacity-60'>⌘K</kbd>
          </button>
        </div>
      </div>

      <div className='mt-7 pt-5 border-t border-black/[0.04] dark:border-white/[0.04] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-gray-400 dark:text-white/30'>
        <span>本站仅提供影视信息聚合检索，不存储任何视频资源</span>
        <span className='hidden sm:inline'>
          按 ⌘K / Ctrl+K 随时唤起全站极速搜索 · 播放页按 ? 查看快捷键
        </span>
      </div>
    </footer>
  );
}
