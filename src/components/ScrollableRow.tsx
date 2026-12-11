import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface ScrollableRowProps {
  children: React.ReactNode;
  scrollDistance?: number;
}

export default function ScrollableRow({
  children,
  scrollDistance = 960,
}: ScrollableRowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showLeftScroll, setShowLeftScroll] = useState(false);
  const [showRightScroll, setShowRightScroll] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const checkScroll = () => {
    if (containerRef.current) {
      const { scrollWidth, clientWidth, scrollLeft } = containerRef.current;
      const threshold = 2;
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
      className='relative group/row -mx-2 sm:-mx-4'
      onMouseEnter={() => {
        setIsHovered(true);
        checkScroll();
      }}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        ref={containerRef}
        className='flex space-x-3 sm:space-x-4 overflow-x-auto scrollbar-hide pt-2 pb-6 sm:pb-8 px-2 sm:px-4'
        onScroll={checkScroll}
      >
        {children}
      </div>

      {/* 网飞风左边缘渐变翻页轨 */}
      {showLeftScroll && (
        <button
          onClick={handleScrollLeftClick}
          aria-label='向左滚动'
          className={`hidden sm:flex absolute left-0 top-2 bottom-8 w-12 md:w-14 items-center justify-center z-30 bg-gradient-to-r from-[#f5f5f5]/95 via-[#f5f5f5]/70 to-transparent dark:from-[#141414]/95 dark:via-[#141414]/75 dark:to-transparent text-gray-800 dark:text-white transition-opacity duration-200 hover:scale-105 ${
            isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <ChevronLeft className='w-8 h-8 drop-shadow-lg' />
        </button>
      )}

      {/* 网飞风右边缘渐变翻页轨 */}
      {showRightScroll && (
        <button
          onClick={handleScrollRightClick}
          aria-label='向右滚动'
          className={`hidden sm:flex absolute right-0 top-2 bottom-8 w-12 md:w-14 items-center justify-center z-30 bg-gradient-to-l from-[#f5f5f5]/95 via-[#f5f5f5]/70 to-transparent dark:from-[#141414]/95 dark:via-[#141414]/75 dark:to-transparent text-gray-800 dark:text-white transition-opacity duration-200 hover:scale-105 ${
            isHovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <ChevronRight className='w-8 h-8 drop-shadow-lg' />
        </button>
      )}
    </div>
  );
}
