import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ScrollableRowProps {
  children: React.ReactNode;
  scrollDistance?: number;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
}

/**
 * 旗舰影院级横向滑动行：
 * 保留丝滑的左右边缘悬浮翻页动画，但通过专属外侧留白槽（gutter）+ pointer-events-none 渐隐层，
 * 确保翻页按钮完全位于海报外侧，彻底杜绝误触海报卡片！
 */
export default function ScrollableRow({
  children,
  scrollDistance = 1040,
  headerLeft,
  headerRight,
}: ScrollableRowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showLeftScroll, setShowLeftScroll] = useState(false);
  const [showRightScroll, setShowRightScroll] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const checkScroll = () => {
    if (containerRef.current) {
      const { scrollWidth, clientWidth, scrollLeft } = containerRef.current;
      const threshold = 6;
      setShowRightScroll(scrollWidth - (scrollLeft + clientWidth) > threshold);
      setShowLeftScroll(scrollLeft > threshold);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener('resize', checkScroll);

    const resizeObserver = new ResizeObserver(() => {
      checkScroll();
    });

    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.removeEventListener('resize', checkScroll);
      resizeObserver.disconnect();
    };
  }, [children]);

  useEffect(() => {
    if (containerRef.current) {
      const observer = new MutationObserver(() => {
        setTimeout(checkScroll, 100);
      });

      observer.observe(containerRef.current, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class'],
      });

      return () => observer.disconnect();
    }
  }, []);

  const handleScrollRightClick = () => {
    containerRef.current?.scrollBy({
      left: scrollDistance,
      behavior: 'smooth',
    });
  };

  const handleScrollLeftClick = () => {
    containerRef.current?.scrollBy({
      left: -scrollDistance,
      behavior: 'smooth',
    });
  };

  return (
    <div
      className='relative'
      onMouseEnter={() => {
        setIsHovered(true);
        checkScroll();
      }}
      onMouseLeave={() => setIsHovered(false)}
    >
      {(headerLeft || headerRight) && (
        <div className='mb-3.5 px-1 flex items-center justify-between gap-4'>
          <div className='min-w-0'>{headerLeft}</div>
          <div className='flex items-center gap-3 flex-shrink-0'>
            {headerRight}
          </div>
        </div>
      )}

      {/* 突破左右容器留白，让边缘翻页按钮严格停留在外侧 56px 走廊中，绝不压在完整海报上 */}
      <div className='relative -mx-4 sm:-mx-10 lg:-mx-14'>
        <div
          ref={containerRef}
          className='flex space-x-4 sm:space-x-5 overflow-x-auto scrollbar-hide pt-3 pb-7 sm:pb-9 px-4 sm:px-10 lg:px-14 scroll-smooth'
          onScroll={checkScroll}
        >
          {children}
        </div>

        {/* 左侧丝滑滑入毛玻璃翻页轨（渐隐层不拦点击，仅圆钮响应） */}
        {showLeftScroll && (
          <div
            className={`hidden sm:flex pointer-events-none absolute left-0 top-0 bottom-6 w-14 items-center justify-start pl-2 z-30 bg-gradient-to-r from-[#f5f5f5] via-[#f5f5f5]/75 to-transparent dark:from-[#141414] dark:via-[#141414]/80 dark:to-transparent transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isHovered
                ? 'opacity-100 translate-x-0'
                : 'opacity-0 -translate-x-2'
            }`}
          >
            <button
              type='button'
              onClick={handleScrollLeftClick}
              aria-label='向左滚动'
              className='pointer-events-auto group/btn w-10 h-10 rounded-full bg-white/90 hover:bg-[#E50914] dark:bg-black/75 dark:hover:bg-[#E50914] backdrop-blur-xl border border-black/10 dark:border-white/20 hover:border-[#E50914] text-gray-900 hover:text-white dark:text-white shadow-[0_8px_28px_rgba(0,0,0,0.65)] hover:shadow-[0_0_24px_rgba(229,9,20,0.6)] flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95'
            >
              <ChevronLeft className='w-5 h-5 transition-transform duration-200 group-hover/btn:-translate-x-0.5' />
            </button>
          </div>
        )}

        {/* 右侧丝滑滑入毛玻璃翻页轨 */}
        {showRightScroll && (
          <div
            className={`hidden sm:flex pointer-events-none absolute right-0 top-0 bottom-6 w-14 items-center justify-end pr-2 z-30 bg-gradient-to-l from-[#f5f5f5] via-[#f5f5f5]/75 to-transparent dark:from-[#141414] dark:via-[#141414]/80 dark:to-transparent transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              isHovered
                ? 'opacity-100 translate-x-0'
                : 'opacity-0 translate-x-2'
            }`}
          >
            <button
              type='button'
              onClick={handleScrollRightClick}
              aria-label='向右滚动'
              className='pointer-events-auto group/btn w-10 h-10 rounded-full bg-white/90 hover:bg-[#E50914] dark:bg-black/75 dark:hover:bg-[#E50914] backdrop-blur-xl border border-black/10 dark:border-white/20 hover:border-[#E50914] text-gray-900 hover:text-white dark:text-white shadow-[0_8px_28px_rgba(0,0,0,0.65)] hover:shadow-[0_0_24px_rgba(229,9,20,0.6)] flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95'
            >
              <ChevronRight className='w-5 h-5 transition-transform duration-200 group-hover/btn:translate-x-0.5' />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
