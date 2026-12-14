/* eslint-disable @typescript-eslint/no-explicit-any */

'use client';

import {
  Bookmark,
  Cat,
  Clover,
  Film,
  Home,
  Radio,
  Star,
  Tv,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

interface MobileBottomNavProps {
  activePath?: string;
}

const MobileBottomNav = ({ activePath }: MobileBottomNavProps) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [navItems, setNavItems] = useState([
    { icon: Home, label: '首页', href: '/' },
    { icon: Film, label: '电影', href: '/douban?type=movie' },
    { icon: Tv, label: '剧集', href: '/douban?type=tv' },
    { icon: Cat, label: '动漫', href: '/douban?type=anime' },
    { icon: Bookmark, label: '片单', href: '/?tab=favorites' },
  ]);

  useEffect(() => {
    const runtimeConfig = (window as any).RUNTIME_CONFIG;
    setNavItems((prev) => {
      const next = [...prev];
      if (
        runtimeConfig?.ENABLE_WEB_LIVE &&
        !next.some((i) => i.href === '/live')
      ) {
        next.push({ icon: Radio, label: '直播', href: '/live' });
      }
      if (
        runtimeConfig?.CUSTOM_CATEGORIES?.length > 0 &&
        !next.some((i) => i.href === '/douban?type=custom')
      ) {
        next.push({ icon: Star, label: '精选', href: '/douban?type=custom' });
      }
      return next;
    });
  }, []);

  const isActive = (href: string) => {
    const qs = searchParams.toString();
    const realPath = qs ? `${pathname}?${qs}` : pathname;
    const current = activePath && activePath !== '/' ? activePath : realPath;

    if (href === '/') {
      return pathname === '/' && searchParams.get('tab') !== 'favorites';
    }
    if (href === '/?tab=favorites') {
      return pathname === '/' && searchParams.get('tab') === 'favorites';
    }
    const typeMatch = href.match(/type=([^&]+)/)?.[1];
    const decodedCurrent = decodeURIComponent(current);
    const decodedHref = decodeURIComponent(href);

    return (
      decodedCurrent === decodedHref ||
      (typeMatch
        ? decodedCurrent.startsWith('/douban') &&
          decodedCurrent.includes(`type=${typeMatch}`)
        : false)
    );
  };

  // 默认 5 项完美等分屏幕宽度；若后台开启了直播/自定义分类则启用横向平滑滚动
  const isScrollable = navItems.length > 5;
  // 保留 Clover 导入以防未来扩展综艺直达（暂不冗余渲染）
  void Clover;

  return (
    <nav
      className='md:hidden fixed left-0 right-0 z-[600] bg-white/95 dark:bg-[#141414]/95 backdrop-blur-2xl border-t border-black/[0.06] dark:border-white/[0.08] overflow-hidden'
      style={{
        bottom: 0,
        paddingBottom: 'env(safe-area-inset-bottom)',
        minHeight: 'calc(3.5rem + env(safe-area-inset-bottom))',
      }}
    >
      <ul
        className={`flex items-center ${
          isScrollable ? 'overflow-x-auto scrollbar-hide' : 'w-full'
        }`}
      >
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <li
              key={item.href}
              className={
                isScrollable ? 'flex-shrink-0 w-[20vw] min-w-[20vw]' : 'flex-1'
              }
            >
              <Link
                href={item.href}
                className='relative flex flex-col items-center justify-center w-full h-14 gap-1 text-[11px] transition-colors'
              >
                {active && (
                  <span className='absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full bg-[#E50914]' />
                )}
                <item.icon
                  className={`h-[21px] w-[21px] transition-colors ${
                    active
                      ? 'text-[#E50914]'
                      : 'text-gray-500 dark:text-white/45'
                  }`}
                />
                <span
                  className={
                    active
                      ? 'text-[#E50914] font-semibold'
                      : 'text-gray-600 dark:text-white/50 font-medium'
                  }
                >
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default MobileBottomNav;
