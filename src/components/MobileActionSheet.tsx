import { Radio, X } from 'lucide-react';
import Image from 'next/image';
import React, { useEffect, useState } from 'react';

interface ActionItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: (e?: React.MouseEvent) => void | Promise<void>;
  color?: 'default' | 'danger' | 'primary';
  disabled?: boolean;
}

interface MobileActionSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  actions: ActionItem[];
  poster?: string;
  sources?: string[];
  isAggregate?: boolean;
  sourceName?: string;
  currentEpisode?: number;
  totalEpisodes?: number;
  origin?: 'vod' | 'live';
}

const MobileActionSheet: React.FC<MobileActionSheetProps> = ({
  isOpen,
  onClose,
  title,
  actions,
  poster,
  sources,
  isAggregate,
  sourceName,
  currentEpisode,
  totalEpisodes,
  origin = 'vod',
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);

  useEffect(() => {
    let animationId: number;
    let timer: NodeJS.Timeout;

    if (isOpen) {
      setIsVisible(true);
      animationId = requestAnimationFrame(() => {
        animationId = requestAnimationFrame(() => {
          setIsAnimating(true);
        });
      });
    } else {
      setIsAnimating(false);
      timer = setTimeout(() => {
        setIsVisible(false);
      }, 200);
    }

    return () => {
      if (animationId) cancelAnimationFrame(animationId);
      if (timer) clearTimeout(timer);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isVisible) {
      const scrollY = window.scrollY;
      const scrollX = window.scrollX;
      const body = document.body;
      const html = document.documentElement;
      const scrollBarWidth = window.innerWidth - html.clientWidth;

      const originalBodyStyle = {
        position: body.style.position,
        top: body.style.top,
        left: body.style.left,
        right: body.style.right,
        width: body.style.width,
        paddingRight: body.style.paddingRight,
        overflow: body.style.overflow,
      };

      body.style.position = 'fixed';
      body.style.top = `-${scrollY}px`;
      body.style.left = `-${scrollX}px`;
      body.style.right = '0';
      body.style.width = '100%';
      body.style.overflow = 'hidden';
      body.style.paddingRight = `${scrollBarWidth}px`;

      return () => {
        body.style.position = originalBodyStyle.position;
        body.style.top = originalBodyStyle.top;
        body.style.left = originalBodyStyle.left;
        body.style.right = originalBodyStyle.right;
        body.style.width = originalBodyStyle.width;
        body.style.paddingRight = originalBodyStyle.paddingRight;
        body.style.overflow = originalBodyStyle.overflow;

        requestAnimationFrame(() => {
          window.scrollTo(scrollX, scrollY);
        });
      };
    }
  }, [isVisible]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    if (isVisible) {
      document.addEventListener('keydown', handleEsc);
      return () => document.removeEventListener('keydown', handleEsc);
    }
  }, [isVisible, onClose]);

  if (!isVisible) return null;

  const getActionColor = (color: ActionItem['color']) => {
    switch (color) {
      case 'danger':
        return 'text-red-500 dark:text-red-400';
      case 'primary':
        return 'text-[#E50914]';
      default:
        return 'text-gray-700 dark:text-white/75';
    }
  };

  const getActionHoverColor = (color: ActionItem['color']) => {
    switch (color) {
      case 'danger':
        return 'hover:bg-red-500/10';
      case 'primary':
        return 'hover:bg-[#E50914]/10';
      default:
        return 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06]';
    }
  };

  return (
    <div
      className='fixed inset-0 z-[9999] flex items-end justify-center'
      onTouchMove={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      style={{ touchAction: 'none' }}
    >
      {/* 背景毛玻璃遮罩 */}
      <div
        className={`absolute inset-0 bg-black/65 transition-opacity duration-200 ease-out ${
          isAnimating ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={onClose}
        onTouchMove={(e) => e.preventDefault()}
        onWheel={(e) => e.preventDefault()}
        style={{
          backdropFilter: 'blur(6px)',
          willChange: 'opacity',
          touchAction: 'none',
        }}
      />

      {/* iOS / Apple TV 风格磨砂操作表单 */}
      <div
        className='relative w-full max-w-lg mx-3 sm:mx-4 mb-4 bg-white dark:bg-[#18181b] border border-black/[0.08] dark:border-white/[0.09] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden transition-all duration-200 ease-out'
        onTouchMove={(e) => e.stopPropagation()}
        style={{
          marginBottom: 'calc(1rem + env(safe-area-inset-bottom))',
          willChange: 'transform, opacity',
          backfaceVisibility: 'hidden',
          transform: isAnimating
            ? 'translateY(0) translateZ(0)'
            : 'translateY(100%) translateZ(0)',
          opacity: isAnimating ? 1 : 0,
          touchAction: 'auto',
        }}
      >
        {/* 顶部拖动指示条 */}
        <div className='flex justify-center pt-2.5 pb-1'>
          <div className='w-9 h-1 rounded-full bg-black/15 dark:bg-white/20' />
        </div>

        {/* 头部 */}
        <div className='flex items-center justify-between px-4 pb-3.5 pt-1.5 border-b border-black/[0.06] dark:border-white/[0.07]'>
          <div className='flex items-center gap-3 flex-1 min-w-0'>
            {poster && (
              <div className='relative w-11 h-16 rounded-lg overflow-hidden bg-[#222226] ring-1 ring-white/10 flex-shrink-0'>
                <Image
                  src={poster}
                  alt={title}
                  fill
                  className={
                    origin === 'live' ? 'object-contain' : 'object-cover'
                  }
                  loading='lazy'
                />
              </div>
            )}
            <div className='min-w-0 flex-1'>
              <div className='flex items-center gap-2 mb-0.5'>
                <h3 className='text-base font-bold text-gray-900 dark:text-white truncate'>
                  {title}
                </h3>
                {sourceName && (
                  <span className='flex-shrink-0 text-[11px] px-2 py-0.5 border border-black/10 dark:border-white/10 rounded text-gray-600 dark:text-white/65 bg-black/[0.03] dark:bg-white/[0.06]'>
                    {origin === 'live' && (
                      <Radio
                        size={11}
                        className='inline-block text-[#E50914] mr-1'
                      />
                    )}
                    {sourceName}
                  </span>
                )}
              </div>
              <p className='text-xs text-gray-500 dark:text-white/45'>
                选择操作
              </p>
            </div>
          </div>

          <button
            type='button'
            onClick={onClose}
            aria-label='关闭'
            className='w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors'
          >
            <X size={18} className='text-gray-500 dark:text-white/55' />
          </button>
        </div>

        {/* 操作列表 */}
        <div className='px-3 py-2'>
          {actions.map((action, index) => (
            <div key={action.id}>
              <button
                type='button'
                onClick={() => {
                  action.onClick();
                  onClose();
                }}
                disabled={action.disabled}
                className={`w-full flex items-center gap-3.5 py-3.5 px-3 rounded-xl transition-all duration-150 ease-out ${
                  action.disabled
                    ? 'opacity-45 cursor-not-allowed'
                    : `${getActionHoverColor(action.color)} active:scale-[0.98]`
                }`}
                style={{ willChange: 'transform, background-color' }}
              >
                <div className='w-5 h-5 flex items-center justify-center flex-shrink-0'>
                  <span
                    className={`transition-colors duration-150 ${
                      action.disabled
                        ? 'text-gray-400 dark:text-white/30'
                        : getActionColor(action.color)
                    }`}
                  >
                    {action.icon}
                  </span>
                </div>

                <span
                  className={`text-left font-medium text-[15px] flex-1 ${
                    action.disabled
                      ? 'text-gray-400 dark:text-white/30'
                      : action.color === 'primary'
                      ? 'text-gray-900 dark:text-white font-semibold'
                      : 'text-gray-900 dark:text-white/90'
                  }`}
                >
                  {action.label}
                </span>

                {action.id === 'play' && currentEpisode && totalEpisodes && (
                  <span className='text-xs px-2 py-0.5 rounded bg-black/5 dark:bg-white/[0.08] text-gray-600 dark:text-white/65 font-medium'>
                    第 {currentEpisode}/{totalEpisodes} 集
                  </span>
                )}
              </button>

              {index < actions.length - 1 && (
                <div className='border-b border-black/[0.05] dark:border-white/[0.05] mx-3' />
              )}
            </div>
          ))}
        </div>

        {/* 播放源信息展示区域 */}
        {isAggregate && sources && sources.length > 0 && (
          <div className='px-4 py-3.5 border-t border-black/[0.06] dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.02]'>
            <div className='flex items-center justify-between mb-2.5'>
              <h4 className='text-xs font-semibold text-gray-800 dark:text-white/85'>
                可用播放源
              </h4>
              <span className='text-[11px] text-gray-500 dark:text-white/45'>
                共 {sources.length} 路
              </span>
            </div>

            <div className='max-h-32 overflow-y-auto'>
              <div className='grid grid-cols-2 gap-2'>
                {sources.map((source, index) => (
                  <div
                    key={index}
                    className='flex items-center gap-2 py-2 px-3 rounded-lg border border-black/[0.06] dark:border-white/[0.07] bg-black/[0.02] dark:bg-[#222226]'
                  >
                    <div className='w-1.5 h-1.5 bg-[#E50914] rounded-full flex-shrink-0' />
                    <span className='text-xs text-gray-700 dark:text-white/75 truncate'>
                      {source}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MobileActionSheet;
