/* eslint-disable @typescript-eslint/no-explicit-any */

'use client';

import {
  Bookmark,
  Cat,
  Clover,
  Film,
  Home,
  Radio,
  Search,
  Star,
  Tv,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { openSpotlightSearch } from '@/lib/cinema-events';

import { BackButton } from './BackButton';
import { useSite } from './SiteProvider';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

interface TopNavProps {
  activePath?: string;
}

const TopNav = ({ activePath = '/' }: TopNavProps) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { siteName } = useSite();
  const [scrolled, setScrolled] = useState(false);

  const [menuItems, setMenuItems] = useState([
    { icon: Home, label: '首页', href: '/' },
    { icon: Film, label: '电影', href: '/douban?type=movie' },
    { icon: Tv, label: '剧集', href: '/douban?type=tv' },
    { icon: Cat, label: '动漫', href: '/douban?type=anime' },
    { icon: Clover, label: '综艺', href: '/douban?type=show' },
    { icon: Bookmark, label: '我的片单', href: '/?tab=favorites' },
  ]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const runtimeConfig = (window as any).RUNTIME_CONFIG;
    if (runtimeConfig?.ENABLE_WEB_LIVE) {
      setMenuItems((prev) => {
        if (prev.some((i) => i.href === '/live')) return prev;
        return [...prev, { icon: Radio, label: '直播', href: '/live' }];
      });
    }
    if (runtimeConfig?.CUSTOM_CATEGORIES?.length > 0) {
      setMenuItems((prev) => {
        if (prev.some((i) => i.href === '/douban?type=custom')) return prev;
        return [
          ...prev,
          { icon: Star, label: '精选', href: '/douban?type=custom' },
        ];
      });
    }
  }, []);

  const isItemActive = (href: string) => {
    const qs = searchParams.toString();
    const realPath = qs ? `${pathname}?${qs}` : pathname;
    if (href === '/')
      return pathname === '/' && searchParams.get('tab') !== 'favorites';
    if (href === '/?tab=favorites')
      return pathname === '/' && searchParams.get('tab') === 'favorites';
    const typeMatch = href.match(/type=([^&]+)/)?.[1];
    const decodedCurrent = decodeURIComponent(realPath);
    const decodedHref = decodeURIComponent(href);
    return (
      decodedCurrent === decodedHref ||
      (typeMatch
        ? decodedCurrent.startsWith('/douban') &&
          decodedCurrent.includes(`type=${typeMatch}`)
        : false)
    );
  };

  const isHeroPage =
    pathname === '/' && searchParams.get('tab') !== 'favorites';

  return (
    <header
      className={`hidden md:flex fixed top-0 left-0 right-0 z-50 h-16 items-center justify-between px-6 lg:px-14 transition-all duration-300 ${
        scrolled || !isHeroPage
          ? 'bg-white/95 dark:bg-[#141414]/95 backdrop-blur-xl shadow-md border-b border-black/5 dark:border-white/8'
          : 'bg-gradient-to-b from-black/85 via-black/45 to-transparent'
      }`}
    >
      <div className='flex items-center gap-8'>
        {['/play', '/live'].includes(activePath) && (
          <div className='-ml-2 mr-1'>
            <BackButton />
          </div>
        )}

        <Link href='/' className='select-none flex items-center gap-2 group'>
          <span className='text-2xl font-black tracking-[0.08em] uppercase text-[#E50914] group-hover:text-[#f6121d] transition-colors drop-shadow-sm'>
            {siteName}
          </span>
        </Link>

        <nav className='flex items-center gap-6'>
          {menuItems.map((item) => {
            const active = isItemActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative text-sm tracking-wide transition-colors duration-200 py-1 ${
                  active
                    ? 'font-bold text-gray-900 dark:text-white'
                    : scrolled || !isHeroPage
                    ? 'font-medium text-gray-600 hover:text-gray-900 dark:text-[#b3b3b3] dark:hover:text-white'
                    : 'font-medium text-white/80 hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className='absolute -bottom-1 left-0 right-0 h-[2px] rounded-full bg-[#E50914]' />
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className='flex items-center gap-3'>
        <button
          type='button'
          onClick={openSpotlightSearch}
          aria-label='搜索影视 (Cmd+K)'
          className={`flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-sm transition-all duration-200 border ${
            scrolled || !isHeroPage
              ? 'bg-gray-100/80 border-gray-200/80 text-gray-700 hover:bg-gray-200/80 dark:bg-white/[0.07] dark:border-white/[0.11] dark:text-white/80 dark:hover:bg-white/[0.14] dark:hover:text-white'
              : 'bg-black/40 border-white/20 text-white/90 hover:bg-black/65 hover:border-white/35 backdrop-blur-md'
          }`}
        >
          <Search className='w-3.5 h-3.5' />
          <span className='hidden lg:inline text-xs tracking-wide'>
            搜索片名 / 演员
          </span>
          <kbd
            className={`hidden xl:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-tight ${
              scrolled || !isHeroPage
                ? 'bg-black/[0.06] text-gray-500 dark:bg-white/10 dark:text-white/45'
                : 'bg-white/15 text-white/70'
            }`}
          >
            ⌘K
          </kbd>
        </button>

        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
};

export default TopNav;
