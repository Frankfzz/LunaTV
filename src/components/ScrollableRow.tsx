import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ScrollableRowProps {
  children: React.ReactNode;
  scrollDistance?: number;
  headerLeft?: React.ReactNode;
  headerRight?: React.ReactNode;
}

/**
 * 无冲突横向滚动行：
 * 翻页箭头统一置于行标题右侧（绝不遮挡海报卡片，彻底避免点击/播放冲突）
 */
export default function ScrollableRow({
  children,
  scrollDistance = 960,
  headerLeft,
  headerRight,
}: ScrollableRowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showLeftScroll, setShowLeftScroll] = useState(false);
  const [showRightScroll, setShowRightScroll] = useState(false);

  const checkScroll = () => {
    if (containerRef.current) {
      const { scrollWidth, clientWidth, scrollLeft } = containerRef.current;
      const threshold = 4;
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

  const hasScrollControls = showLeftScroll || showRightScroll;

  return (
    <div className='relative'>
      {(headerLeft || headerRight || hasScrollControls) && (
        <div className='mb-3.5 px-1 flex items-center justify-between gap-4'>
          <div className='min-w-0'>{headerLeft}</div>
          <div className='flex items-center gap-2.5 flex-shrink-0'>
            {hasScrollControls && (
              <div className='hidden sm:flex items-center gap-1.5'>
                <button
                  type='button'
                  onClick={handleScrollLeftClick}
                  disabled={!showLeftScroll}
                  aria-label='向左滚动'
                  className='w-8 h-8 rounded-full bg-black/5 hover:bg-black/15 dark:bg-white/[0.08] dark:hover:bg-white/20 border border-black/10 dark:border-white/10 text-gray-800 dark:text-white flex items-center justify-center transition-all disabled:opacity-25 disabled:cursor-not-allowed'
                >
                  <ChevronLeft className='w-4 h-4' />
                </button>
                <button
                  type='button'
                  onClick={handleScrollRightClick}
                  disabled={!showRightScroll}
                  aria-label='向右滚动'
                  className='w-8 h-8 rounded-full bg-black/5 hover:bg-black/15 dark:bg-white/[0.08] dark:hover:bg-white/20 border border-black/10 dark:border-white/10 text-gray-800 dark:text-white flex items-center justify-center transition-all disabled:opacity-25 disabled:cursor-not-allowed'
                >
                  <ChevronRight className='w-4 h-4' />
                </button>
              </div>
            )}
            {headerRight}
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        className='flex space-x-4 sm:space-x-5 overflow-x-auto scrollbar-hide pt-2 pb-6 sm:pb-8 -mx-1 px-1'
        onScroll={checkScroll}
      >
        {children}
      </div>
    </div>
  );
}
