/* eslint-disable react-hooks/exhaustive-deps */

import { Clock, Target, Tv } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { formatTimeToHHMM, parseCustomTimeFormat } from '@/lib/time';

interface EpgProgram {
  start: string;
  end: string;
  title: string;
}

interface EpgScrollableRowProps {
  programs: EpgProgram[];
  currentTime?: Date;
  isLoading?: boolean;
}

export default function EpgScrollableRow({
  programs,
  currentTime = new Date(),
  isLoading = false,
}: EpgScrollableRowProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [currentPlayingIndex, setCurrentPlayingIndex] = useState<number>(-1);

  // 处理滚轮事件，实现横向滚动
  const handleWheel = (e: WheelEvent) => {
    if (isHovered && containerRef.current) {
      e.preventDefault(); // 阻止默认的竖向滚动

      const container = containerRef.current;
      const scrollAmount = e.deltaY * 4; // 增加滚动速度

      // 根据滚轮方向进行横向滚动
      container.scrollBy({
        left: scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  // 阻止页面竖向滚动
  const preventPageScroll = (e: WheelEvent) => {
    if (isHovered) {
      e.preventDefault();
    }
  };

  // 自动滚动到正在播放的节目
  const scrollToCurrentProgram = () => {
    if (containerRef.current) {
      const currentProgramIndex = programs.findIndex((program) =>
        isCurrentlyPlaying(program)
      );
      if (currentProgramIndex !== -1) {
        const programElement = containerRef.current.children[
          currentProgramIndex
        ] as HTMLElement;
        if (programElement) {
          const container = containerRef.current;
          const programLeft = programElement.offsetLeft;
          const containerWidth = container.clientWidth;
          const programWidth = programElement.offsetWidth;

          // 计算滚动位置，使正在播放的节目居中显示
          const scrollLeft =
            programLeft - containerWidth / 2 + programWidth / 2;

          container.scrollTo({
            left: Math.max(0, scrollLeft),
            behavior: 'smooth',
          });
        }
      }
    }
  };

  useEffect(() => {
    if (isHovered) {
      // 鼠标悬停时阻止页面滚动
      document.addEventListener('wheel', preventPageScroll, { passive: false });
      document.addEventListener('wheel', handleWheel, { passive: false });
    } else {
      // 鼠标离开时恢复页面滚动
      document.removeEventListener('wheel', preventPageScroll);
      document.removeEventListener('wheel', handleWheel);
    }

    return () => {
      document.removeEventListener('wheel', preventPageScroll);
      document.removeEventListener('wheel', handleWheel);
    };
  }, [isHovered]);

  // 组件加载后自动滚动到正在播放的节目
  useEffect(() => {
    // 延迟执行，确保DOM完全渲染
    const timer = setTimeout(() => {
      // 初始化当前正在播放的节目索引
      const initialPlayingIndex = programs.findIndex((program) =>
        isCurrentlyPlaying(program)
      );
      setCurrentPlayingIndex(initialPlayingIndex);
      scrollToCurrentProgram();
    }, 100);

    return () => clearTimeout(timer);
  }, [programs, currentTime]);

  // 定时刷新正在播放状态
  useEffect(() => {
    // 每分钟刷新一次正在播放状态
    const interval = setInterval(() => {
      // 更新当前正在播放的节目索引
      const newPlayingIndex = programs.findIndex((program) => {
        try {
          const start = parseCustomTimeFormat(program.start);
          const end = parseCustomTimeFormat(program.end);
          return currentTime >= start && currentTime < end;
        } catch {
          return false;
        }
      });

      if (newPlayingIndex !== currentPlayingIndex) {
        setCurrentPlayingIndex(newPlayingIndex);
        // 如果正在播放的节目发生变化，自动滚动到新位置
        scrollToCurrentProgram();
      }
    }, 60000); // 60秒 = 1分钟

    return () => clearInterval(interval);
  }, [programs, currentTime, currentPlayingIndex]);

  // 格式化时间显示
  const formatTime = (timeString: string) => {
    return formatTimeToHHMM(timeString);
  };

  // 判断节目是否正在播放
  const isCurrentlyPlaying = (program: EpgProgram) => {
    try {
      const start = parseCustomTimeFormat(program.start);
      const end = parseCustomTimeFormat(program.end);
      return currentTime >= start && currentTime < end;
    } catch {
      return false;
    }
  };

  // 加载中状态
  if (isLoading) {
    return (
      <div className='pt-4'>
        <div className='mb-3 flex items-center justify-between'>
          <h4 className='text-xs sm:text-sm font-semibold text-gray-700 dark:text-white/80 flex items-center gap-2'>
            <Clock className='w-3.5 h-3.5 text-[#E50914]' />
            今日节目单
          </h4>
        </div>
        <div className='min-h-[100px] sm:min-h-[116px] flex items-center justify-center'>
          <div className='flex items-center gap-3 text-gray-500 dark:text-white/50'>
            <div className='w-5 h-5 border-2 border-white/15 border-t-[#E50914] rounded-full animate-spin' />
            <span className='text-sm'>加载节目单...</span>
          </div>
        </div>
      </div>
    );
  }

  // 无节目单状态
  if (!programs || programs.length === 0) {
    return (
      <div className='pt-4'>
        <div className='mb-3 flex items-center justify-between'>
          <h4 className='text-xs sm:text-sm font-semibold text-gray-700 dark:text-white/80 flex items-center gap-2'>
            <Clock className='w-3.5 h-3.5 text-[#E50914]' />
            今日节目单
          </h4>
        </div>
        <div className='min-h-[100px] sm:min-h-[116px] flex items-center justify-center'>
          <div className='flex items-center gap-2.5 text-gray-400 dark:text-white/35'>
            <Tv className='w-4 h-4' />
            <span className='text-sm'>暂无节目单数据</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className='pt-4 mt-2'>
      <div className='mb-3 flex items-center justify-between'>
        <h4 className='text-xs sm:text-sm font-semibold text-gray-700 dark:text-white/80 flex items-center gap-2'>
          <Clock className='w-3.5 h-3.5 text-[#E50914]' />
          今日节目单
        </h4>
        {currentPlayingIndex !== -1 && (
          <button
            type='button'
            onClick={scrollToCurrentProgram}
            className='flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-gray-600 dark:text-white/75 hover:text-[#E50914] dark:hover:text-white bg-black/[0.04] dark:bg-white/[0.06] hover:bg-[#E50914]/10 rounded-full border border-black/[0.06] dark:border-white/[0.08] hover:border-[#E50914]/40 transition-all duration-200'
            title='滚动到当前播放位置'
          >
            <Target className='w-3 h-3 text-[#E50914]' />
            <span>定位当前</span>
          </button>
        )}
      </div>

      <div
        className='relative'
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div
          ref={containerRef}
          className='flex gap-2.5 overflow-x-auto scrollbar-hide py-2 pb-4 min-h-[100px] sm:min-h-[116px]'
        >
          {programs.map((program, index) => {
            const isPlaying = index === currentPlayingIndex;
            const isFinishedProgram = index < currentPlayingIndex;

            return (
              <div
                key={index}
                className={`flex-shrink-0 w-40 sm:w-48 p-3 rounded-xl border transition-all duration-200 flex flex-col min-h-[100px] sm:min-h-[116px] ${
                  isPlaying
                    ? 'bg-[#E50914]/10 dark:bg-[#E50914]/15 border-[#E50914]/50'
                    : isFinishedProgram
                    ? 'bg-black/[0.03] dark:bg-white/[0.02] border-black/[0.05] dark:border-white/[0.05] opacity-60'
                    : 'bg-white dark:bg-[#1c1c1f] border-black/[0.06] dark:border-white/[0.07]'
                }`}
              >
                {/* 时间显示在顶部 */}
                <div className='flex items-center justify-between mb-2 flex-shrink-0 font-mono'>
                  <span
                    className={`text-xs font-semibold ${
                      isPlaying
                        ? 'text-[#E50914]'
                        : isFinishedProgram
                        ? 'text-gray-400 dark:text-white/40'
                        : 'text-gray-700 dark:text-white/75'
                    }`}
                  >
                    {formatTime(program.start)}
                  </span>
                  <span className='text-[11px] text-gray-400 dark:text-white/35'>
                    {formatTime(program.end)}
                  </span>
                </div>

                {/* 标题在中间 */}
                <div
                  className={`text-xs sm:text-sm font-medium flex-1 ${
                    isPlaying
                      ? 'text-gray-900 dark:text-white font-semibold'
                      : isFinishedProgram
                      ? 'text-gray-500 dark:text-white/45'
                      : 'text-gray-800 dark:text-white/85'
                  }`}
                  style={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    lineHeight: '1.4',
                    maxHeight: '2.8em',
                  }}
                  title={program.title}
                >
                  {program.title}
                </div>

                {/* 正在播放状态在底部 */}
                {isPlaying && (
                  <div className='mt-auto pt-1.5 flex items-center gap-1.5 flex-shrink-0'>
                    <div className='w-1.5 h-1.5 bg-[#E50914] rounded-full animate-pulse' />
                    <span className='text-[11px] text-[#E50914] font-semibold'>
                      正在播出
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
