'use client';

import { Search } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

import { openSpotlightSearch } from '@/lib/cinema-events';

import { BackButton } from './BackButton';
import { useSite } from './SiteProvider';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

interface MobileHeaderProps {
  showBackButton?: boolean;
}

const MobileHeader = ({ showBackButton = false }: MobileHeaderProps) => {
  const { siteName } = useSite();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [scrolled, setScrolled] = useState(false);

  const isHeroPage =
    pathname === '/' && searchParams.get('tab') !== 'favorites';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isTransparent = isHeroPage && !scrolled;

  return (
    <header
      className={`md:hidden fixed top-0 left-0 right-0 z-[999] w-full transition-all duration-300 ${
        isTransparent
          ? 'bg-gradient-to-b from-black/80 via-black/35 to-transparent border-b border-transparent'
          : 'bg-white/92 dark:bg-[#141414]/92 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08] shadow-sm'
      }`}
    >
      <div className='h-12 flex items-center justify-between px-3.5'>
        {/* 左侧：快速搜索按钮 + 可选返回按钮 */}
        <div className='flex items-center gap-1'>
          {showBackButton && <BackButton />}
          <button
            type='button'
            onClick={openSpotlightSearch}
            aria-label='快速搜索'
            className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
              isTransparent
                ? 'text-white/90 hover:bg-white/15'
                : 'text-gray-700 hover:bg-black/5 dark:text-white/80 dark:hover:bg-white/10'
            }`}
          >
            <Search className='w-[19px] h-[19px]' />
          </button>
        </div>

        {/* 右侧按钮 */}
        <div className='flex items-center gap-1.5'>
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>

      {/* 中间：Logo（绝对居中） */}
      <div className='absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'>
        <Link
          href='/'
          className='text-lg font-black tracking-[0.09em] uppercase text-[#E50914] hover:opacity-85 transition-opacity drop-shadow-sm'
        >
          {siteName}
        </Link>
      </div>
    </header>
  );
};

export default MobileHeader;
